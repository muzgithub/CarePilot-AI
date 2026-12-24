import crypto from 'crypto'
import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { Patient } from '../models/Patient.js'
import { Payment } from '../models/Payment.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'
import { PaymentCheckout } from '../models/PaymentCheckout.js'
import { User } from '../models/User.js'
import { deliverToUser, notifyAdmins } from './notificationService.js'
import { canAccessPatient } from './patientService.js'
import { applyPatientIdScope } from '../utils/scopeFilters.js'
import {
  createRazorpayOrder,
  isRazorpayConfigured,
  razorpayPublicConfig,
  verifyRazorpaySignature,
} from '../utils/razorpay.js'
import { auditFromPayment } from './paymentAuditService.js'
import { emailPaymentReceipt } from './paymentPayLinkService.js'
import { notifyCombinedPayNudge } from './paymentCronService.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function mapPayment(row, extras = {}) {
  const patient = extras.patient || null
  const appointment = extras.appointment || null
  const order = extras.order || null
  const prescription = extras.prescription || null
  const receiver = extras.receiver || null
  const doctorName = extras.doctorName || null

  const billType = row.appointment_id
    ? 'doctor_fee'
    : row.pharmacy_order_id
      ? 'medicine_fee'
      : 'other'
  const billLabel =
    billType === 'doctor_fee'
      ? 'Doctor fee'
      : billType === 'medicine_fee'
        ? 'Medicine fee'
        : 'Other'

  return {
    id: row._id.toString(),
    payment_number: row.payment_number,
    bill_type: billType,
    bill_label: billLabel,
    patient_id: row.patient_id ? row.patient_id.toString() : null,
    patient_name: patient?.full_name || null,
    patient_code: patient?.patient_code || null,
    patient_user_id: patient?.user_id ? patient.user_id.toString() : null,
    appointment_id: row.appointment_id ? row.appointment_id.toString() : null,
    appointment_number: appointment?.appointment_number || null,
    doctor_name: doctorName,
    pharmacy_order_id: row.pharmacy_order_id ? row.pharmacy_order_id.toString() : null,
    pharmacy_order_number: order?.order_number || null,
    prescription_id: prescription?._id ? prescription._id.toString() : order?.prescription_id?.toString() || null,
    prescription_number: prescription?.prescription_number || null,
    amount: Math.round(Number(row.amount || 0) * 100) / 100,
    method: row.method,
    reference: row.reference,
    status: row.status,
    notes: row.notes,
    paid_at: row.paid_at,
    created_at: row.created_at,
    created_by_user_id: row.created_by_user_id ? row.created_by_user_id.toString() : null,
    batch_group_id: row.batch_group_id || null,
    payment_channel: row.payment_channel || 'simulated',
    received_by_user_id: row.received_by_user_id ? row.received_by_user_id.toString() : null,
    received_by_name: receiver?.full_name || null,
    received_by_role: receiver?.role || null,
    gateway_order_id: row.gateway_order_id || null,
    gateway_payment_id: row.gateway_payment_id || null,
    manual_note: row.manual_note || null,
  }
}

async function mapPayments(rows) {
  const patientIds = [...new Set(rows.map((row) => row.patient_id?.toString()).filter(Boolean))]
  const appointmentIds = [...new Set(rows.map((row) => row.appointment_id?.toString()).filter(Boolean))]
  const orderIds = [...new Set(rows.map((row) => row.pharmacy_order_id?.toString()).filter(Boolean))]
  const receiverIds = [...new Set(rows.map((row) => row.received_by_user_id?.toString()).filter(Boolean))]

  const [patients, appointments, orders, receivers] = await Promise.all([
    patientIds.length ? Patient.find({ _id: { $in: patientIds } }).lean() : [],
    appointmentIds.length ? Appointment.find({ _id: { $in: appointmentIds } }).lean() : [],
    orderIds.length ? PharmacyOrder.find({ _id: { $in: orderIds } }).lean() : [],
    receiverIds.length ? User.find({ _id: { $in: receiverIds } }).select('full_name role').lean() : [],
  ])

  const prescriptionIds = [
    ...new Set(orders.map((order) => order.prescription_id?.toString()).filter(Boolean)),
  ]
  const doctorIds = [
    ...new Set(appointments.map((appt) => appt.doctor_id?.toString()).filter(Boolean)),
  ]
  const [prescriptions, doctors] = await Promise.all([
    prescriptionIds.length ? Prescription.find({ _id: { $in: prescriptionIds } }).lean() : [],
    doctorIds.length ? Doctor.find({ _id: { $in: doctorIds } }).select('full_name').lean() : [],
  ])

  const patientMap = new Map(patients.map((p) => [p._id.toString(), p]))
  const appointmentMap = new Map(appointments.map((a) => [a._id.toString(), a]))
  const orderMap = new Map(orders.map((o) => [o._id.toString(), o]))
  const receiverMap = new Map(receivers.map((u) => [u._id.toString(), u]))
  const prescriptionMap = new Map(prescriptions.map((rx) => [rx._id.toString(), rx]))
  const doctorMap = new Map(doctors.map((d) => [d._id.toString(), d]))

  return rows.map((row) => {
    const appointment = row.appointment_id ? appointmentMap.get(row.appointment_id.toString()) || null : null
    const order = row.pharmacy_order_id ? orderMap.get(row.pharmacy_order_id.toString()) || null : null
    return mapPayment(row, {
      patient: row.patient_id ? patientMap.get(row.patient_id.toString()) || null : null,
      appointment,
      order,
      prescription: order?.prescription_id
        ? prescriptionMap.get(order.prescription_id.toString()) || null
        : null,
      receiver: row.received_by_user_id
        ? receiverMap.get(row.received_by_user_id.toString()) || null
        : null,
      doctorName: appointment?.doctor_id
        ? doctorMap.get(appointment.doctor_id.toString())?.full_name || null
        : null,
    })
  })
}

async function mapPaymentDoc(row) {
  const [mapped] = await mapPayments([row])
  return mapped
}

function canAccess(actor, payment) {
  if (['admin', 'navigator', 'medical'].includes(actor.role)) return true
  if (actor.role === 'patient') {
    return payment.patient_user_id && String(payment.patient_user_id) === String(actor._id)
  }
  return false
}

async function assertPaymentActor(actor, patientId, { allowMedical = false } = {}) {
  if (['admin', 'navigator'].includes(actor.role)) return
  if (actor.role === 'medical') {
    if (!allowMedical) throw httpError('Forbidden', 403)
    return
  }
  if (actor.role === 'patient') {
    const patient = await Patient.findById(patientId)
    if (!patient || String(patient.user_id) !== String(actor._id)) throw httpError('Forbidden', 403)
    return
  }
  if (actor.role === 'doctor') {
    const patient = await Patient.findById(patientId)
    if (!patient || !(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)
    return
  }
  throw httpError('Forbidden', 403)
}

async function findOpenPendingId(field, id) {
  const filter = { status: 'pending' }
  filter[field] = id
  const row = await Payment.findOne(filter).sort({ created_at: -1 }).select('_id')
  return row ? row._id.toString() : null
}

async function isPaid(field, id) {
  const filter = { status: 'paid' }
  filter[field] = id
  return Boolean(await Payment.exists(filter))
}

function buildReference(method, input) {
  if (method === 'upi') {
    const upi = String(input.upi_id || 'carepilot@upi').trim()
    return `UPI:${upi || 'carepilot@upi'}`
  }
  if (method === 'card') {
    const digits = String(input.card_last4 || '4242').replace(/\D/g, '') || '4242'
    return `CARD:****${digits.slice(-4)}`
  }
  const receipt = String(input.cash_receipt || '').trim()
  return `CASH:${receipt || `RCPT-${crypto.randomBytes(3).toString('hex').toUpperCase()}`}`
}

async function notifyPending(payment, label) {
  if (!payment) return
  const amount = Number(payment.amount || 0).toFixed(2)
  if (payment.patient_user_id) {
    await deliverToUser({
      user_id: payment.patient_user_id,
      channel: 'in_app',
      title: 'Payment pending',
      body: `Please pay ₹${amount} for ${label}. Open Payments to complete checkout.`,
      priority: 'urgent',
      also_email: true,
      cta_url: '/app/payments',
      cta_label: 'Pay now',
    })
  }
  const who = payment.patient_name || 'A patient'
  await notifyAdmins(
    `Payment pending — ${payment.patient_code || 'patient'}`,
    `${who} has ₹${amount} pending for ${label} (${payment.payment_number}).`,
    'urgent',
  )
}

async function notifyPaid(payment) {
  if (!payment) return
  const amount = Number(payment.amount || 0).toFixed(2)
  if (payment.patient_user_id) {
    await deliverToUser({
      user_id: payment.patient_user_id,
      channel: 'in_app',
      title: 'Payment received',
      body: `Thank you. We received ₹${amount} for ${payment.payment_number || 'your bill'}.`,
      priority: 'normal',
      also_email: true,
      cta_url: '/app/payments',
      cta_label: 'View payments',
    })
  }
  await notifyAdmins(
    'Payment received',
    `${payment.patient_name || 'Patient'} paid ₹${amount} (${payment.payment_number || ''}).`,
    'normal',
  )
}

export async function listPayments(actor, query = {}) {
  const page = Math.max(1, Number(query.page) || 1)
  const perPage = Math.min(50, Math.max(5, Number(query.per_page || query.perPage) || 10))
  const filter = {}

  if (actor.role === 'medical') {
    // Pharmacy desk: medicine fees + pending doctor fees for walk-in collection
    filter.$or = [
      { pharmacy_order_id: { $ne: null } },
      { status: 'pending', appointment_id: { $ne: null } },
    ]
  } else if (actor.role === 'patient') {
    await applyPatientIdScope(actor, filter, query.patient_id)
  } else if (actor.role === 'doctor') {
    const { doctorAccessiblePatientIds } = await import('./patientService.js')
    const ids = await doctorAccessiblePatientIds(actor._id)
    filter.patient_id = { $in: ids }
    if (query.patient_id && mongoose.isValidObjectId(query.patient_id)) {
      await applyPatientIdScope(actor, filter, query.patient_id)
    }
  } else {
    await applyPatientIdScope(actor, filter, query.patient_id)
  }

  if (query.status) filter.status = query.status
  if (query.method) filter.method = query.method

  let ids = null
  if (query.prescription_id && mongoose.isValidObjectId(query.prescription_id)) {
    const orders = await PharmacyOrder.find({ prescription_id: query.prescription_id }).select('_id')
    ids = orders.map((o) => o._id)
    filter.pharmacy_order_id = { $in: ids }
  }

  const [total, rows] = await Promise.all([
    Payment.countDocuments(filter),
    Payment.find(filter)
      .sort({ created_at: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
  ])

  // Prefer pending first like PHP
  const items = await mapPayments(rows)
  items.sort((a, b) => {
    const rank = { pending: 0, failed: 1, paid: 2 }
    return (rank[a.status] ?? 9) - (rank[b.status] ?? 9)
  })

  const summary = {
    pending: 0,
    paid: 0,
    failed: 0,
    pending_amount: 0,
    paid_amount: 0,
  }
  if (['admin', 'navigator'].includes(actor.role)) {
    const groups = await Payment.aggregate([
      { $group: { _id: '$status', cnt: { $sum: 1 }, total: { $sum: '$amount' } } },
    ])
    for (const g of groups) {
      if (g._id in summary) summary[g._id] = g.cnt
      if (g._id === 'pending') summary.pending_amount = Math.round(Number(g.total || 0) * 100) / 100
      if (g._id === 'paid') summary.paid_amount = Math.round(Number(g.total || 0) * 100) / 100
    }
  }

  return {
    items,
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
    summary,
    disclaimer: DISCLAIMER,
  }
}

export async function listPayable(actor) {
  if (actor.role === 'medical') throw httpError('Forbidden', 403)

  const patientFilter = {}
  if (actor.role === 'patient') {
    const mine = await Patient.find({ user_id: actor._id }).select('_id')
    patientFilter.patient_id = { $in: mine.map((p) => p._id) }
  } else if (actor.role === 'doctor') {
    const { doctorAccessiblePatientIds } = await import('./patientService.js')
    const ids = await doctorAccessiblePatientIds(actor._id)
    patientFilter.patient_id = { $in: ids }
  }

  // Doctor fee only after visit is completed (not at booking).
  const [appointments, orders] = await Promise.all([
    Appointment.find({
      ...patientFilter,
      status: 'completed',
      fee: { $gt: 0 },
    })
      .sort({ completed_at: -1, scheduled_at: -1 })
      .limit(30)
      .lean(),
    PharmacyOrder.find({
      ...patientFilter,
      status: { $in: ['pending', 'fulfilled'] },
      total_amount: { $gt: 0 },
    })
      .sort({ created_at: -1 })
      .limit(30)
      .lean(),
  ])

  const appointmentIds = appointments.map((row) => row._id)
  const orderIds = orders.map((row) => row._id)
  const patientIds = [
    ...new Set([
      ...appointments.map((row) => row.patient_id.toString()),
      ...orders.map((row) => row.patient_id.toString()),
    ]),
  ]
  const doctorIds = [...new Set(appointments.map((row) => row.doctor_id.toString()))]
  const prescriptionIds = [
    ...new Set(orders.map((row) => row.prescription_id).filter(Boolean).map((id) => id.toString())),
  ]

  const [paidAppointments, paidOrders, patients, doctors, prescriptions] = await Promise.all([
    appointmentIds.length
      ? Payment.find({ status: 'paid', appointment_id: { $in: appointmentIds } })
          .select('appointment_id')
          .lean()
      : [],
    orderIds.length
      ? Payment.find({ status: 'paid', pharmacy_order_id: { $in: orderIds } })
          .select('pharmacy_order_id')
          .lean()
      : [],
    patientIds.length
      ? Patient.find({ _id: { $in: patientIds } }).select('full_name patient_code').lean()
      : [],
    doctorIds.length ? Doctor.find({ _id: { $in: doctorIds } }).select('full_name').lean() : [],
    prescriptionIds.length
      ? Prescription.find({ _id: { $in: prescriptionIds } }).select('prescription_number').lean()
      : [],
  ])

  const paidAppointmentIds = new Set(paidAppointments.map((row) => row.appointment_id.toString()))
  const paidOrderIds = new Set(paidOrders.map((row) => row.pharmacy_order_id.toString()))
  const patientMap = new Map(patients.map((row) => [row._id.toString(), row]))
  const doctorMap = new Map(doctors.map((row) => [row._id.toString(), row]))
  const prescriptionMap = new Map(prescriptions.map((row) => [row._id.toString(), row]))

  const apptItems = []
  for (const a of appointments) {
    if (paidAppointmentIds.has(a._id.toString())) continue
    const patient = patientMap.get(a.patient_id.toString())
    const doctorName = doctorMap.get(a.doctor_id.toString())?.full_name || 'doctor'
    apptItems.push({
      type: 'appointment',
      bill_type: 'doctor_fee',
      bill_label: 'Doctor fee',
      appointment_id: a._id.toString(),
      pharmacy_order_id: null,
      label: a.appointment_number,
      description: `Doctor fee · consultation with ${doctorName}`,
      amount: Math.round(Number(a.fee || 0) * 100) / 100,
      patient_id: a.patient_id.toString(),
      patient_name: patient?.full_name || null,
      patient_code: patient?.patient_code || null,
      when: a.completed_at || a.scheduled_at,
    })
  }

  const orderItems = []
  for (const o of orders) {
    if (paidOrderIds.has(o._id.toString())) continue
    const patient = patientMap.get(o.patient_id.toString())
    const rx = o.prescription_id ? prescriptionMap.get(o.prescription_id.toString()) : null
    const rxLabel = rx?.prescription_number || o.order_number
    const itemCount = Array.isArray(o.items) ? o.items.length : 0
    orderItems.push({
      type: 'pharmacy_order',
      bill_type: 'medicine_fee',
      bill_label: 'Medicine fee',
      appointment_id: null,
      pharmacy_order_id: o._id.toString(),
      label: o.order_number,
      description: `Medicine fee · ${rxLabel}${itemCount ? ` · ${itemCount} item(s)` : ''} (${o.status})`,
      amount: Math.round(Number(o.total_amount || 0) * 100) / 100,
      patient_id: o.patient_id.toString(),
      patient_name: patient?.full_name || null,
      patient_code: patient?.patient_code || null,
      when: o.created_at,
    })
  }

  return {
    items: [...apptItems, ...orderItems].sort(
      (a, b) => new Date(b.when || 0).getTime() - new Date(a.when || 0).getTime(),
    ),
    methods: ['upi', 'card', 'cash'],
    disclaimer: DISCLAIMER,
  }
}

export async function findPayment(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await Payment.findById(id)
  if (!row) return null
  const payment = await mapPaymentDoc(row)
  if (actor.role === 'doctor') {
    await assertPaymentActor(actor, row.patient_id)
  } else if (!canAccess(actor, payment)) {
    throw httpError('Forbidden', 403)
  }
  payment.disclaimer = DISCLAIMER
  payment.success = payment.status === 'paid'
  if (payment.batch_group_id) {
    const siblings = await Payment.find({
      batch_group_id: payment.batch_group_id,
      status: 'paid',
    }).sort({ created_at: 1 })
    payment.batch_payments = await mapPayments(siblings)
    payment.batch_total = payment.batch_payments.reduce((s, p) => s + Number(p.amount || 0), 0)
    payment.is_combined = payment.batch_payments.length > 1
  } else {
    payment.batch_payments = null
    payment.batch_total = null
    payment.is_combined = false
  }
  return payment
}

export async function simulatePayment(input, actor) {
  const payment = await payOnePayableItem(input, actor, { notify: true })
  return payment
}

function normalizePayableTarget(raw) {
  const appointmentId =
    raw.appointment_id && mongoose.isValidObjectId(raw.appointment_id) ? raw.appointment_id : null
  const orderId =
    raw.pharmacy_order_id && mongoose.isValidObjectId(raw.pharmacy_order_id)
      ? raw.pharmacy_order_id
      : null
  return { appointmentId, orderId }
}

async function payOnePayableItem(input, actor, { batchGroupId = null, notify = true, allowMedical = false } = {}) {
  if (actor.role === 'medical' && !allowMedical) throw httpError('Forbidden', 403)

  const method = String(input.method || '').toLowerCase()
  const paymentChannel = input.payment_channel || 'simulated'
  const { appointmentId, orderId } = normalizePayableTarget(input)
  const forceFail = Boolean(input.force_fail)

  const errors = {}
  if (!['upi', 'card', 'cash'].includes(method)) {
    errors.method = 'Method must be upi, card, or cash.'
  }
  if ((appointmentId ? 1 : 0) + (orderId ? 1 : 0) !== 1) {
    errors.target = 'Provide either appointment_id or pharmacy_order_id.'
  }
  if (Object.keys(errors).length) throw httpError('Validation failed', 422, errors)

  let amount
  let patientId
  let pendingId

  if (appointmentId) {
    const appointment = await Appointment.findById(appointmentId)
    if (!appointment) throw httpError('Appointment not found', 404)
    await assertPaymentActor(actor, appointment.patient_id, { allowMedical })
    amount = Number(appointment.fee || 0)
    patientId = appointment.patient_id
    if (await isPaid('appointment_id', appointmentId)) throw httpError('Already paid', 409)
    pendingId = await findOpenPendingId('appointment_id', appointmentId)
  } else {
    const order = await PharmacyOrder.findById(orderId)
    if (!order) throw httpError('Pharmacy order not found', 404)
    await assertPaymentActor(actor, order.patient_id, { allowMedical })
    amount = Number(order.total_amount || 0)
    patientId = order.patient_id
    if (await isPaid('pharmacy_order_id', orderId)) throw httpError('Already paid', 409)
    pendingId = await findOpenPendingId('pharmacy_order_id', orderId)
  }

  if (amount <= 0) throw httpError('Nothing to pay', 400)

  const reference =
    paymentChannel === 'razorpay' && input.gateway_payment_id
      ? `Razorpay:${input.gateway_payment_id}`
      : paymentChannel === 'manual'
        ? `Manual:${method.toUpperCase()}`
        : buildReference(method, input)
  const status = forceFail ? 'failed' : 'paid'
  const paidAt = status === 'paid' ? new Date() : null
  const notes = batchGroupId
    ? `Combined checkout · batch ${batchGroupId}`
    : input.manual_note
      ? String(input.manual_note)
      : paymentChannel === 'manual'
        ? `Manual collection by staff`
        : paymentChannel === 'razorpay'
          ? 'Razorpay online payment'
          : forceFail
            ? 'Simulated failure'
            : 'Simulated payment'

  let id
  const shared = {
    method,
    reference,
    status,
    paid_at: paidAt,
    notes,
    amount: Math.round(amount * 100) / 100,
    batch_group_id: batchGroupId || null,
    payment_channel: paymentChannel,
    received_by_user_id: input.received_by_user_id || null,
    gateway_order_id: input.gateway_order_id || null,
    gateway_payment_id: input.gateway_payment_id || null,
    manual_note: input.manual_note || null,
  }

  if (pendingId) {
    await Payment.findByIdAndUpdate(pendingId, shared)
    id = pendingId
  } else {
    const row = await Payment.create({
      payment_number: await Payment.nextNumber(),
      patient_id: patientId,
      appointment_id: appointmentId,
      pharmacy_order_id: orderId,
      created_by_user_id: actor._id,
      ...shared,
    })
    id = row._id.toString()
  }

  const payment = await findPayment(id, actor)
  if (payment && status === 'paid' && notify) {
    try {
      await notifyPaid(payment)
      await emailPaymentReceipt(payment)
      if (paymentChannel === 'manual') {
        await auditFromPayment(payment, 'manual_collect', actor)
      } else if (paymentChannel === 'razorpay') {
        await auditFromPayment(payment, 'razorpay_verify', actor, {
          gateway_order_id: input.gateway_order_id,
          gateway_payment_id: input.gateway_payment_id,
        })
      } else {
        await auditFromPayment(payment, 'simulated', actor)
      }
      if (payment.patient_user_id) {
        await notifyCombinedPayNudge(payment.patient_user_id, payment.patient_name)
      }
    } catch {
      /* never break payment */
    }
  }
  return payment
}

/** Pay multiple bills in one checkout (same patient). */
export async function simulateBatchPayment(input, actor) {
  if (actor.role === 'medical') throw httpError('Forbidden', 403)

  const method = String(input.method || '').toLowerCase()
  const items = Array.isArray(input.items) ? input.items : []
  const forceFail = Boolean(input.force_fail)

  const errors = {}
  if (!['upi', 'card', 'cash'].includes(method)) {
    errors.method = 'Method must be upi, card, or cash.'
  }
  if (!items.length) errors.items = 'Select at least one bill to pay.'
  if (items.length > 15) errors.items = 'Too many bills in one checkout (max 15).'
  if (Object.keys(errors).length) throw httpError('Validation failed', 422, errors)

  const batchGroupId = crypto.randomUUID()
  const payments = []
  let patientId = null

  for (let i = 0; i < items.length; i += 1) {
    const item = items[i]
    const payload = {
      method,
      force_fail: forceFail,
      ...(method === 'upi' ? { upi_id: input.upi_id } : {}),
      ...(method === 'card' ? { card_last4: input.card_last4 } : {}),
      ...item,
    }
    const payment = await payOnePayableItem(payload, actor, {
      batchGroupId,
      notify: false,
    })
    if (patientId && payment.patient_id && String(patientId) !== String(payment.patient_id)) {
      throw httpError('All bills in a combined payment must belong to the same patient', 422, {
        items: 'Mixed patients are not allowed in one checkout.',
      })
    }
    patientId = payment.patient_id
    payments.push(payment)
  }

  const total = payments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  if (payments.length && payments[0].status === 'paid') {
    try {
      await notifyAdmins(
        'Combined payment received',
        `${payments[0].patient_name || 'Patient'} paid ₹${total.toFixed(2)} (${payments.length} bill(s)).`,
        'normal',
      )
      if (payments[0].patient_user_id) {
        await deliverToUser({
          user_id: payments[0].patient_user_id,
          channel: 'in_app',
          title: 'Combined payment successful',
          body: `Thank you. We received ₹${total.toFixed(2)} for ${payments.length} bill(s).`,
          priority: 'normal',
          also_email: true,
          cta_url: '/app/payments',
          cta_label: 'View payments',
        })
      }
    } catch {
      /* optional */
    }
  }

  return {
    batch_group_id: batchGroupId,
    payments,
    total: Math.round(total * 100) / 100,
    payment_count: payments.length,
    patient_id: patientId,
    patient_name: payments[0]?.patient_name || null,
    patient_code: payments[0]?.patient_code || null,
    method,
    paid_at: payments[0]?.paid_at || null,
    disclaimer: DISCLAIMER,
  }
}

export function paymentGatewayConfig() {
  return {
    ...razorpayPublicConfig(),
    simulated_fallback: !isRazorpayConfigured(),
  }
}

async function resolvePayableItems(items, actor) {
  if (!Array.isArray(items) || !items.length) {
    throw httpError('Validation failed', 422, { items: 'Select at least one bill.' })
  }
  const resolved = []
  let patientId = null
  for (const raw of items) {
    const { appointmentId, orderId } = normalizePayableTarget(raw)
    if ((appointmentId ? 1 : 0) + (orderId ? 1 : 0) !== 1) {
      throw httpError('Validation failed', 422, { items: 'Each bill must reference one target.' })
    }
    let amount = 0
    let pid = null
    let label = null
    if (appointmentId) {
      const appointment = await Appointment.findById(appointmentId)
      if (!appointment) throw httpError('Appointment not found', 404)
      await assertPaymentActor(actor, appointment.patient_id)
      amount = Number(appointment.fee || 0)
      pid = appointment.patient_id
      label = appointment.appointment_number
      if (await isPaid('appointment_id', appointmentId)) throw httpError('Already paid', 409)
    } else {
      const order = await PharmacyOrder.findById(orderId)
      if (!order) throw httpError('Pharmacy order not found', 404)
      await assertPaymentActor(actor, order.patient_id)
      amount = Number(order.total_amount || 0)
      pid = order.patient_id
      label = order.order_number
      if (await isPaid('pharmacy_order_id', orderId)) throw httpError('Already paid', 409)
    }
    if (patientId && String(patientId) !== String(pid)) {
      throw httpError('All bills must belong to the same patient', 422)
    }
    patientId = pid
    if (amount <= 0) throw httpError('Nothing to pay', 400)
    resolved.push({
      appointment_id: appointmentId,
      pharmacy_order_id: orderId,
      amount: Math.round(amount * 100) / 100,
      label,
    })
  }
  return { items: resolved, patientId, total: resolved.reduce((s, i) => s + i.amount, 0) }
}

/** Create Razorpay order for patient online checkout (test or live keys). */
export async function createPaymentGatewayOrder(input, actor) {
  if (actor.role === 'medical') throw httpError('Forbidden', 403)
  if (!isRazorpayConfigured()) {
    throw httpError('Razorpay is not configured. Add RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET to .env', 503)
  }

  const { items, patientId, total } = await resolvePayableItems(input.items, actor)
  const batchGroupId = items.length > 1 ? crypto.randomUUID() : null
  const totalPaise = Math.round(total * 100)
  const receipt = `CP-${Date.now()}`.slice(0, 40)

  const order = await createRazorpayOrder({
    amountPaise: totalPaise,
    receipt,
    notes: {
      patient_id: String(patientId),
      bill_count: String(items.length),
    },
  })

  await PaymentCheckout.create({
    razorpay_order_id: order.id,
    patient_id: patientId,
    items,
    total_amount: total,
    total_paise: totalPaise,
    batch_group_id: batchGroupId,
    created_by_user_id: actor._id,
    status: 'created',
  })

  const patient = await Patient.findById(patientId).select('full_name email phone')

  return {
    order_id: order.id,
    amount: total,
    amount_paise: totalPaise,
    currency: order.currency || 'INR',
    batch_group_id: batchGroupId,
    patient: {
      name: patient?.full_name || 'Patient',
      email: patient?.email || undefined,
      contact: patient?.phone || undefined,
    },
    gateway: razorpayPublicConfig(),
    disclaimer: DISCLAIMER,
  }
}

/** Verify Razorpay payment and mark bill(s) paid. */
export async function verifyPaymentGateway(input, actor) {
  if (actor.role === 'medical') throw httpError('Forbidden', 403)

  const orderId = String(input.razorpay_order_id || '').trim()
  const paymentId = String(input.razorpay_payment_id || '').trim()
  const signature = String(input.razorpay_signature || '').trim()

  if (!orderId || !paymentId || !signature) {
    throw httpError('Validation failed', 422, {
      gateway: 'razorpay_order_id, razorpay_payment_id, and razorpay_signature are required.',
    })
  }

  if (!verifyRazorpaySignature({ orderId, paymentId, signature })) {
    throw httpError('Invalid payment signature', 400)
  }

  const session = await PaymentCheckout.findOne({ razorpay_order_id: orderId })
  if (!session) throw httpError('Checkout session not found', 404)
  if (session.status === 'paid') {
    const existing = await Payment.findOne({ gateway_order_id: orderId }).sort({ created_at: -1 })
    if (existing) {
      const payment = await findPayment(existing._id.toString(), actor)
      return { payments: payment.batch_payments || [payment], batch_group_id: session.batch_group_id, total: session.total_amount, payment }
    }
  }

  const payments = []
  for (const item of session.items) {
    const payload = {
      method: String(input.method || 'upi').toLowerCase(),
      payment_channel: 'razorpay',
      gateway_order_id: orderId,
      gateway_payment_id: paymentId,
      ...(item.appointment_id
        ? { appointment_id: item.appointment_id.toString() }
        : { pharmacy_order_id: item.pharmacy_order_id.toString() }),
    }
    const payment = await payOnePayableItem(payload, actor, {
      batchGroupId: session.batch_group_id,
      notify: false,
    })
    payments.push(payment)
  }

  session.status = 'paid'
  await session.save()

  const total = payments.reduce((s, p) => s + Number(p.amount || 0), 0)
  if (payments[0]?.patient_user_id) {
    try {
      await deliverToUser({
        user_id: payments[0].patient_user_id,
        channel: 'in_app',
        title: 'Payment successful',
        body: `Thank you. Razorpay payment of ₹${total.toFixed(2)} received.`,
        priority: 'normal',
        also_email: true,
        cta_url: `/app/payments/${payments[0].id}/success`,
        cta_label: 'View receipt',
      })
    } catch {
      /* optional */
    }
  }
  await notifyAdmins(
    'Online payment received',
    `${payments[0]?.patient_name || 'Patient'} paid ₹${total.toFixed(2)} via Razorpay.`,
    'normal',
  )

  return {
    batch_group_id: session.batch_group_id,
    payments,
    total: Math.round(total * 100) / 100,
    payment: payments[0],
    disclaimer: DISCLAIMER,
  }
}

/** Staff manual collection — cash/card/upi at desk with receiver recorded. */
export async function collectManualPayment(input, actor) {
  if (!['admin', 'navigator', 'doctor', 'medical'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }

  const method = String(input.method || 'cash').toLowerCase()
  if (!['cash', 'card', 'upi'].includes(method)) {
    throw httpError('Validation failed', 422, { method: 'Use cash, card, or upi.' })
  }

  const staffNote = String(input.note || input.manual_note || '').trim() || null
  const receiverLabel = actor.full_name || actor.email || 'Staff'

  if (Array.isArray(input.items) && input.items.length > 0) {
    const batchGroupId = input.items.length > 1 ? crypto.randomUUID() : null
    const payments = []
    for (const item of input.items) {
      const payment = await payOnePayableItem(
        {
          method,
          payment_channel: 'manual',
          received_by_user_id: actor._id,
          manual_note: staffNote || `Received by ${receiverLabel} (${actor.role})`,
          ...item,
        },
        actor,
        { batchGroupId, notify: false, allowMedical: true },
      )
      payments.push(payment)
    }
    const total = payments.reduce((s, p) => s + Number(p.amount || 0), 0)
    return {
      batch_group_id: batchGroupId,
      payments,
      total: Math.round(total * 100) / 100,
      received_by_name: receiverLabel,
      received_by_role: actor.role,
      disclaimer: DISCLAIMER,
    }
  }

  const payment = await payOnePayableItem(
    {
      method,
      payment_channel: 'manual',
      received_by_user_id: actor._id,
      manual_note: staffNote || `Received by ${receiverLabel} (${actor.role})`,
      appointment_id: input.appointment_id,
      pharmacy_order_id: input.pharmacy_order_id,
    },
    actor,
    { notify: true, allowMedical: true },
  )

  return {
    payment,
    received_by_name: receiverLabel,
    received_by_role: actor.role,
    disclaimer: DISCLAIMER,
  }
}

/** Create a pending Doctor fee bill after visit completion (idempotent). */
export async function ensurePendingForAppointment(appointmentId, actor) {
  if (!mongoose.isValidObjectId(appointmentId)) return null
  const appointment = await Appointment.findById(appointmentId)
  if (!appointment || appointment.status !== 'completed') return null
  if (Number(appointment.fee || 0) <= 0) return null
  if (
    (await findOpenPendingId('appointment_id', appointmentId)) ||
    (await isPaid('appointment_id', appointmentId))
  ) {
    return null
  }

  const doctor = appointment.doctor_id ? await Doctor.findById(appointment.doctor_id) : null
  const doctorName = doctor?.full_name || 'doctor'

  const row = await Payment.create({
    payment_number: await Payment.nextNumber(),
    patient_id: appointment.patient_id,
    appointment_id: appointmentId,
    pharmacy_order_id: null,
    amount: Math.round(Number(appointment.fee) * 100) / 100,
    method: 'upi',
    reference: null,
    status: 'pending',
    created_by_user_id: actor?._id || null,
    notes: `Doctor fee · consultation with ${doctorName} · ${appointment.appointment_number}`,
  })

  const payment = await mapPaymentDoc(row)
  try {
    await notifyPending(payment, `Doctor fee (${appointment.appointment_number})`)
  } catch {
    // never break parent
  }
  return payment
}

/** Create a pending Medicine fee bill after dispense / pharmacy order (idempotent). */
export async function ensurePendingForOrder(orderId, actor) {
  if (!mongoose.isValidObjectId(orderId)) return null
  const order = await PharmacyOrder.findById(orderId)
  if (!order || Number(order.total_amount || 0) <= 0) return null
  if (
    (await findOpenPendingId('pharmacy_order_id', orderId)) ||
    (await isPaid('pharmacy_order_id', orderId))
  ) {
    return null
  }

  let rxPart = `order ${order.order_number}`
  if (order.prescription_id) {
    const rx = await Prescription.findById(order.prescription_id)
    if (rx?.prescription_number) rxPart = `prescription ${rx.prescription_number}`
  }
  const lines = Array.isArray(order.items) ? order.items.length : 0
  const qtyTotal = Array.isArray(order.items)
    ? order.items.reduce((s, it) => s + Number(it.quantity || 0), 0)
    : 0

  const row = await Payment.create({
    payment_number: await Payment.nextNumber(),
    patient_id: order.patient_id,
    appointment_id: null,
    pharmacy_order_id: orderId,
    amount: Math.round(Number(order.total_amount) * 100) / 100,
    method: 'upi',
    reference: null,
    status: 'pending',
    created_by_user_id: actor?._id || null,
    notes: `Medicine fee · ${rxPart}${lines ? ` · ${lines} line(s)` : ''}${qtyTotal ? ` · qty ${qtyTotal}` : ''} · ${order.order_number}`,
  })

  const payment = await mapPaymentDoc(row)
  try {
    await notifyPending(payment, `Medicine fee (${rxPart})`)
  } catch {
    // never break parent
  }
  return payment
}

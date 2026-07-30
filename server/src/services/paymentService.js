import crypto from 'crypto'
import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { Patient } from '../models/Patient.js'
import { Payment } from '../models/Payment.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'
import { deliverToUser, notifyAdmins } from './notificationService.js'
import { canAccessPatient } from './patientService.js'
import { applyPatientIdScope } from '../utils/scopeFilters.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

async function mapPayment(row) {
  const [patient, appointment, order] = await Promise.all([
    row.patient_id ? Patient.findById(row.patient_id) : null,
    row.appointment_id ? Appointment.findById(row.appointment_id) : null,
    row.pharmacy_order_id ? PharmacyOrder.findById(row.pharmacy_order_id) : null,
  ])
  let prescription = null
  if (order?.prescription_id) {
    prescription = await Prescription.findById(order.prescription_id)
  }

  return {
    id: row._id.toString(),
    payment_number: row.payment_number,
    patient_id: row.patient_id ? row.patient_id.toString() : null,
    patient_name: patient?.full_name || null,
    patient_code: patient?.patient_code || null,
    patient_user_id: patient?.user_id ? patient.user_id.toString() : null,
    appointment_id: row.appointment_id ? row.appointment_id.toString() : null,
    appointment_number: appointment?.appointment_number || null,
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
  }
}

function canAccess(actor, payment) {
  if (['admin', 'navigator'].includes(actor.role)) return true
  if (actor.role === 'patient') {
    return payment.patient_user_id && String(payment.patient_user_id) === String(actor._id)
  }
  return false
}

async function assertPaymentActor(actor, patientId) {
  if (['admin', 'navigator'].includes(actor.role)) return
  if (actor.role === 'medical') throw httpError('Forbidden', 403)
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
    throw httpError('Forbidden', 403)
  }

  if (actor.role === 'patient') {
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

  const total = await Payment.countDocuments(filter)
  const rows = await Payment.find(filter)
    .sort({ created_at: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)

  // Prefer pending first like PHP
  const items = await Promise.all(rows.map(mapPayment))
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

  const appointments = await Appointment.find({
    ...patientFilter,
    status: { $in: ['scheduled', 'completed'] },
    fee: { $gt: 0 },
  })
    .sort({ scheduled_at: -1 })
    .limit(30)

  const apptItems = []
  for (const a of appointments) {
    if (await isPaid('appointment_id', a._id)) continue
    const [patient, doctor] = await Promise.all([
      Patient.findById(a.patient_id),
      Doctor.findById(a.doctor_id),
    ])
    apptItems.push({
      type: 'appointment',
      appointment_id: a._id.toString(),
      pharmacy_order_id: null,
      label: a.appointment_number,
      description: `Consultation with ${doctor?.full_name || 'doctor'}`,
      amount: Math.round(Number(a.fee || 0) * 100) / 100,
      patient_id: a.patient_id.toString(),
      patient_name: patient?.full_name || null,
      patient_code: patient?.patient_code || null,
      when: a.scheduled_at,
    })
  }

  const orders = await PharmacyOrder.find({
    ...patientFilter,
    status: { $in: ['pending', 'fulfilled'] },
    total_amount: { $gt: 0 },
  })
    .sort({ created_at: -1 })
    .limit(30)

  const orderItems = []
  for (const o of orders) {
    if (await isPaid('pharmacy_order_id', o._id)) continue
    const patient = await Patient.findById(o.patient_id)
    orderItems.push({
      type: 'pharmacy_order',
      appointment_id: null,
      pharmacy_order_id: o._id.toString(),
      label: o.order_number,
      description: `Pharmacy order (${o.status})`,
      amount: Math.round(Number(o.total_amount || 0) * 100) / 100,
      patient_id: o.patient_id.toString(),
      patient_name: patient?.full_name || null,
      patient_code: patient?.patient_code || null,
      when: o.created_at,
    })
  }

  return {
    items: [...apptItems, ...orderItems],
    methods: ['upi', 'card', 'cash'],
    disclaimer: DISCLAIMER,
  }
}

export async function findPayment(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await Payment.findById(id)
  if (!row) return null
  const payment = await mapPayment(row)
  if (actor.role === 'doctor') {
    await assertPaymentActor(actor, row.patient_id)
  } else if (!canAccess(actor, payment)) {
    throw httpError('Forbidden', 403)
  }
  payment.disclaimer = DISCLAIMER
  payment.success = payment.status === 'paid'
  return payment
}

export async function simulatePayment(input, actor) {
  if (actor.role === 'medical') throw httpError('Forbidden', 403)

  const method = String(input.method || '').toLowerCase()
  const appointmentId =
    input.appointment_id && mongoose.isValidObjectId(input.appointment_id)
      ? input.appointment_id
      : null
  const orderId =
    input.pharmacy_order_id && mongoose.isValidObjectId(input.pharmacy_order_id)
      ? input.pharmacy_order_id
      : null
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
    await assertPaymentActor(actor, appointment.patient_id)
    amount = Number(appointment.fee || 0)
    patientId = appointment.patient_id
    if (await isPaid('appointment_id', appointmentId)) throw httpError('Already paid', 409)
    pendingId = await findOpenPendingId('appointment_id', appointmentId)
  } else {
    const order = await PharmacyOrder.findById(orderId)
    if (!order) throw httpError('Pharmacy order not found', 404)
    await assertPaymentActor(actor, order.patient_id)
    amount = Number(order.total_amount || 0)
    patientId = order.patient_id
    if (await isPaid('pharmacy_order_id', orderId)) throw httpError('Already paid', 409)
    pendingId = await findOpenPendingId('pharmacy_order_id', orderId)
  }

  if (amount <= 0) throw httpError('Nothing to pay', 400)

  const reference = buildReference(method, input)
  const status = forceFail ? 'failed' : 'paid'
  const paidAt = status === 'paid' ? new Date() : null
  const notes = forceFail ? 'Simulated failure' : 'Simulated payment'

  let id
  if (pendingId) {
    await Payment.findByIdAndUpdate(pendingId, {
      method,
      reference,
      status,
      paid_at: paidAt,
      notes,
      amount: Math.round(amount * 100) / 100,
    })
    id = pendingId
  } else {
    const row = await Payment.create({
      payment_number: await Payment.nextNumber(),
      patient_id: patientId,
      appointment_id: appointmentId,
      pharmacy_order_id: orderId,
      amount: Math.round(amount * 100) / 100,
      method,
      reference,
      status,
      created_by_user_id: actor._id,
      paid_at: paidAt,
      notes,
    })
    id = row._id.toString()
  }

  const payment = await findPayment(id, actor)
  if (payment && status === 'paid') {
    try {
      await notifyPaid(payment)
    } catch {
      // never break payment
    }
  }
  return payment
}

/** Create a pending payment bill + notify patient and admin (idempotent). */
export async function ensurePendingForAppointment(appointmentId, actor) {
  if (!mongoose.isValidObjectId(appointmentId)) return null
  const appointment = await Appointment.findById(appointmentId)
  if (!appointment || Number(appointment.fee || 0) <= 0) return null
  if (
    (await findOpenPendingId('appointment_id', appointmentId)) ||
    (await isPaid('appointment_id', appointmentId))
  ) {
    return null
  }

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
    notes: `Visit fee pending for ${appointment.appointment_number}`,
  })

  const payment = await mapPayment(row)
  try {
    await notifyPending(payment, `visit ${appointment.appointment_number}`)
  } catch {
    // never break parent
  }
  return payment
}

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

  let label = `order ${order.order_number}`
  if (order.prescription_id) {
    const rx = await Prescription.findById(order.prescription_id)
    if (rx?.prescription_number) label = `prescription ${rx.prescription_number}`
  }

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
    notes: `Medicine payment pending for ${label}`,
  })

  const payment = await mapPayment(row)
  try {
    await notifyPending(payment, label)
  } catch {
    // never break parent
  }
  return payment
}

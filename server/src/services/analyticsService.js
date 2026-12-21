import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { FollowUp } from '../models/FollowUp.js'
import { Patient } from '../models/Patient.js'
import { Payment } from '../models/Payment.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'

function pad(n) {
  return String(n).padStart(2, '0')
}

function dayLabel(date) {
  const d = new Date(date)
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  return `${pad(d.getDate())} ${months[d.getMonth()]}`
}

function ymd(date) {
  const d = new Date(date)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

async function patientIdsForActor(actor) {
  if (actor.role !== 'patient') return null
  const mine = await Patient.find({ user_id: actor._id }).select('_id')
  return mine.map((p) => p._id)
}

async function doctorIdForActor(actor) {
  if (actor.role !== 'doctor') return null
  const doctor = await Doctor.findOne({ user_id: actor._id }).select('_id')
  return doctor?._id || null
}

export async function analyticsReport(actor, daysInput = 14) {
  const days = Math.min(90, Math.max(7, Number(daysInput) || 14))
  const patientIds = await patientIdsForActor(actor)
  const doctorId = await doctorIdForActor(actor)

  const apptFilter = {}
  if (patientIds) apptFilter.patient_id = { $in: patientIds }
  if (doctorId) apptFilter.doctor_id = doctorId

  const payFilter = {}
  if (patientIds) payFilter.patient_id = { $in: patientIds }

  const rxFilter = {}
  if (patientIds) rxFilter.patient_id = { $in: patientIds }
  if (doctorId) rxFilter.doctor_id = doctorId

  const orderFilter = {}
  if (patientIds) orderFilter.patient_id = { $in: patientIds }

  const fuFilter = {}
  if (patientIds) fuFilter.patient_id = { $in: patientIds }

  const startDate = new Date()
  startDate.setHours(0, 0, 0, 0)
  startDate.setDate(startDate.getDate() - (days - 1))

  const groupStatus = (Model, filter, field = 'status') =>
    Model.aggregate([
      { $match: filter },
      { $group: { _id: `$${field}`, value: { $sum: 1 } } },
      { $sort: { value: -1 } },
    ]).then((rows) => rows.map((r) => ({ name: r._id, value: r.value })))

  const [
    patientsCount,
    appointments,
    revenueAgg,
    prescriptions,
    pharmacy_orders,
    open_reminders,
    rangeAppts,
    rangePays,
    appointments_by_status,
    paymentsByMethodRaw,
    prescriptions_by_status,
    pharmacy_orders_by_status,
    followups_by_type,
    topMedicinesRaw,
    recentRows,
  ] = await Promise.all([
    actor.role === 'patient' ? Promise.resolve(1) : Patient.countDocuments({ is_active: true }),
    Appointment.countDocuments(apptFilter),
    Payment.aggregate([
      { $match: { ...payFilter, status: 'paid' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Prescription.countDocuments(rxFilter),
    PharmacyOrder.countDocuments(orderFilter),
    FollowUp.countDocuments({ ...fuFilter, status: 'scheduled' }),
    Appointment.find({ ...apptFilter, scheduled_at: { $gte: startDate } })
      .select('scheduled_at')
      .lean(),
    Payment.find({
      ...payFilter,
      status: 'paid',
      $or: [{ paid_at: { $gte: startDate } }, { paid_at: null, created_at: { $gte: startDate } }],
    })
      .select('amount paid_at created_at')
      .lean(),
    groupStatus(Appointment, apptFilter),
    Payment.aggregate([
      { $match: { ...payFilter, status: 'paid' } },
      { $group: { _id: '$method', value: { $sum: '$amount' } } },
      { $sort: { value: -1 } },
    ]),
    groupStatus(Prescription, rxFilter),
    groupStatus(PharmacyOrder, orderFilter),
    groupStatus(FollowUp, fuFilter, 'type'),
    Prescription.aggregate([
      { $match: { ...rxFilter } },
      { $unwind: '$items' },
      { $group: { _id: '$items.medicine_name', times_prescribed: { $sum: 1 } } },
      { $sort: { times_prescribed: -1, _id: 1 } },
      { $limit: 8 },
    ]),
    Payment.find({ ...payFilter, status: 'paid' })
      .sort({ paid_at: -1, created_at: -1 })
      .limit(8)
      .lean(),
  ])

  const revenue = revenueAgg[0]?.total || 0

  const apptCountsByDate = {}
  for (const a of rangeAppts) {
    if (!a.scheduled_at) continue
    const key = ymd(a.scheduled_at)
    apptCountsByDate[key] = (apptCountsByDate[key] || 0) + 1
  }

  const revByDate = {}
  for (const p of rangePays) {
    const dt = p.paid_at || p.created_at
    if (!dt) continue
    const key = ymd(dt)
    revByDate[key] = (revByDate[key] || 0) + Number(p.amount || 0)
  }

  const appointments_by_day = []
  const revenue_by_day = []
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - i)
    const date = ymd(d)
    const label = dayLabel(d)
    appointments_by_day.push({ date, label, count: apptCountsByDate[date] || 0 })
    revenue_by_day.push({
      date,
      label,
      amount: Math.round((revByDate[date] || 0) * 100) / 100,
    })
  }

  const payments_by_method = paymentsByMethodRaw.map((r) => ({
    name: String(r._id || '').toUpperCase(),
    value: Math.round(Number(r.value || 0) * 100) / 100,
  }))

  const top_medicines = topMedicinesRaw.map((r) => ({
    name: r._id,
    times_prescribed: r.times_prescribed,
  }))

  const recentPatientIds = [...new Set(recentRows.map((r) => r.patient_id).filter(Boolean))]
  const recentPatients = recentPatientIds.length
    ? await Patient.find({ _id: { $in: recentPatientIds } }).select('full_name patient_code').lean()
    : []
  const patientMap = Object.fromEntries(recentPatients.map((p) => [String(p._id), p]))

  const recent_payments = recentRows.map((row) => {
    const pat = patientMap[String(row.patient_id)]
    return {
      id: row._id.toString(),
      payment_number: row.payment_number,
      amount: Number(row.amount || 0),
      method: row.method,
      status: row.status,
      patient_name: pat?.full_name || null,
      patient_code: pat?.patient_code || null,
      paid_at: row.paid_at || row.created_at,
    }
  })

  return {
    range_days: days,
    generated_at: new Date().toISOString(),
    kpis: [
      { key: 'patients', label: 'Patients', value: patientsCount },
      { key: 'appointments', label: 'Appointments', value: appointments },
      { key: 'revenue', label: 'Paid revenue', value: revenue, format: 'currency' },
      { key: 'prescriptions', label: 'Prescriptions', value: prescriptions },
      { key: 'pharmacy_orders', label: 'Pharmacy orders', value: pharmacy_orders },
      { key: 'open_reminders', label: 'Open reminders', value: open_reminders },
    ],
    charts: {
      appointments_by_day,
      appointments_by_status,
      payments_by_method,
      revenue_by_day,
      prescriptions_by_status,
      pharmacy_orders_by_status,
      followups_by_type,
    },
    tables: {
      top_medicines,
      recent_payments,
    },
    disclaimer: DISCLAIMER,
  }
}

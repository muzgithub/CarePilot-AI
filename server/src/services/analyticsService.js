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

  const patientsCount =
    actor.role === 'patient' ? 1 : await Patient.countDocuments({ is_active: true })
  const appointments = await Appointment.countDocuments(apptFilter)
  const revenueAgg = await Payment.aggregate([
    { $match: { ...payFilter, status: 'paid' } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ])
  const revenue = revenueAgg[0]?.total || 0
  const prescriptions = await Prescription.countDocuments(rxFilter)
  const pharmacy_orders = await PharmacyOrder.countDocuments(orderFilter)
  const open_reminders = await FollowUp.countDocuments({ ...fuFilter, status: 'scheduled' })

  const appointments_by_day = []
  const revenue_by_day = []
  for (let i = days - 1; i >= 0; i -= 1) {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    d.setDate(d.getDate() - i)
    const next = new Date(d)
    next.setDate(next.getDate() + 1)
    const date = ymd(d)

    const apptCount = await Appointment.countDocuments({
      ...apptFilter,
      scheduled_at: { $gte: d, $lt: next },
    })
    appointments_by_day.push({ date, label: dayLabel(d), count: apptCount })

    const dayPay = await Payment.aggregate([
      {
        $match: {
          ...payFilter,
          status: 'paid',
          $or: [
            { paid_at: { $gte: d, $lt: next } },
            { paid_at: null, created_at: { $gte: d, $lt: next } },
          ],
        },
      },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ])
    revenue_by_day.push({
      date,
      label: dayLabel(d),
      amount: Math.round(Number(dayPay[0]?.total || 0) * 100) / 100,
    })
  }

  const groupStatus = async (Model, filter, field = 'status') => {
    const rows = await Model.aggregate([
      { $match: filter },
      { $group: { _id: `$${field}`, value: { $sum: 1 } } },
      { $sort: { value: -1 } },
    ])
    return rows.map((r) => ({ name: r._id, value: r.value }))
  }

  const payments_by_method = (
    await Payment.aggregate([
      { $match: { ...payFilter, status: 'paid' } },
      { $group: { _id: '$method', value: { $sum: '$amount' } } },
      { $sort: { value: -1 } },
    ])
  ).map((r) => ({
    name: String(r._id || '').toUpperCase(),
    value: Math.round(Number(r.value || 0) * 100) / 100,
  }))

  // Top medicines from prescription items
  const topMedMatch = { ...rxFilter }
  const top_medicines = (
    await Prescription.aggregate([
      { $match: topMedMatch },
      { $unwind: '$items' },
      { $group: { _id: '$items.medicine_name', times_prescribed: { $sum: 1 } } },
      { $sort: { times_prescribed: -1, _id: 1 } },
      { $limit: 8 },
    ])
  ).map((r) => ({ name: r._id, times_prescribed: r.times_prescribed }))

  const recentRows = await Payment.find({ ...payFilter, status: 'paid' })
    .sort({ paid_at: -1, created_at: -1 })
    .limit(8)
  const recent_payments = []
  for (const row of recentRows) {
    const patient = await Patient.findById(row.patient_id)
    recent_payments.push({
      id: row._id.toString(),
      payment_number: row.payment_number,
      amount: Number(row.amount || 0),
      method: row.method,
      status: row.status,
      patient_name: patient?.full_name || null,
      paid_at: row.paid_at || row.created_at,
    })
  }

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
      appointments_by_status: await groupStatus(Appointment, apptFilter),
      payments_by_method,
      revenue_by_day,
      prescriptions_by_status: await groupStatus(Prescription, rxFilter),
      pharmacy_orders_by_status: await groupStatus(PharmacyOrder, orderFilter),
      followups_by_type: await groupStatus(FollowUp, fuFilter, 'type'),
    },
    tables: {
      top_medicines,
      recent_payments,
    },
    disclaimer: DISCLAIMER,
  }
}

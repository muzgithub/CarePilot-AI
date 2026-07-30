import { Appointment } from '../models/Appointment.js'
import { Assignment } from '../models/Assignment.js'
import { Doctor } from '../models/Doctor.js'
import { Notification } from '../models/Notification.js'
import { Patient } from '../models/Patient.js'
import { Payment } from '../models/Payment.js'

function pad(n) {
  return String(n).padStart(2, '0')
}

function startOfDay(d = new Date()) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

function endOfDay(d = new Date()) {
  const x = startOfDay(d)
  x.setDate(x.getDate() + 1)
  return x
}

function startOfMonth(d = new Date()) {
  return new Date(d.getFullYear(), d.getMonth(), 1)
}

function ymd(date) {
  const d = new Date(date)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

async function scopeForActor(actor) {
  if (actor.role === 'patient') {
    const patients = await Patient.find({ user_id: actor._id }).select('_id')
    return { role: 'patient', patientIds: patients.map((p) => p._id), doctorId: null }
  }
  if (actor.role === 'doctor') {
    const doctor = await Doctor.findOne({ user_id: actor._id }).select('_id')
    return { role: 'doctor', patientIds: null, doctorId: doctor?._id || null }
  }
  return { role: actor.role, patientIds: null, doctorId: null }
}

function appointmentMatch(scope) {
  const match = {}
  if (scope.patientIds) match.patient_id = { $in: scope.patientIds }
  if (scope.doctorId) match.doctor_id = scope.doctorId
  return match
}

async function unreadCount(userId) {
  return Notification.countDocuments({ user_id: userId, is_read: false })
}

async function stats(actor, scope) {
  const now = new Date()
  const todayStart = startOfDay(now)
  const todayEnd = endOfDay(now)
  const monthStart = startOfMonth(now)
  const base = appointmentMatch(scope)

  if (scope.role === 'patient') {
    const [appointmentsToday, upcoming, spentAgg, unread] = await Promise.all([
      Appointment.countDocuments({
        ...base,
        scheduled_at: { $gte: todayStart, $lt: todayEnd },
        status: { $in: ['scheduled', 'completed'] },
      }),
      Appointment.countDocuments({
        ...base,
        scheduled_at: { $gte: now },
        status: 'scheduled',
      }),
      Payment.aggregate([
        {
          $match: {
            patient_id: { $in: scope.patientIds },
            status: 'paid',
            paid_at: { $gte: monthStart },
          },
        },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      unreadCount(actor._id),
    ])

    return [
      { key: 'appointments_today', label: 'Appointments today', value: appointmentsToday },
      { key: 'upcoming', label: 'Upcoming', value: upcoming },
      {
        key: 'spent_month',
        label: 'Spent this month',
        value: spentAgg[0]?.total || 0,
        format: 'currency',
      },
      { key: 'unread', label: 'Unread alerts', value: unread },
    ]
  }

  if (scope.role === 'doctor') {
    const doctorId = scope.doctorId
    const [appointmentsToday, upcoming, assigned, unread] = await Promise.all([
      doctorId
        ? Appointment.countDocuments({
            doctor_id: doctorId,
            scheduled_at: { $gte: todayStart, $lt: todayEnd },
            status: { $in: ['scheduled', 'completed'] },
          })
        : 0,
      doctorId
        ? Appointment.countDocuments({
            doctor_id: doctorId,
            scheduled_at: { $gte: now },
            status: 'scheduled',
          })
        : 0,
      doctorId
        ? Assignment.countDocuments({ doctor_id: doctorId, status: 'active' })
        : 0,
      unreadCount(actor._id),
    ])

    let patients = 0
    if (doctorId) {
      const fromAppts = await Appointment.distinct('patient_id', { doctor_id: doctorId })
      const fromAssign = await Assignment.distinct('patient_id', {
        doctor_id: doctorId,
        status: 'active',
      })
      patients = new Set([...fromAppts.map(String), ...fromAssign.map(String)]).size
    }

    return [
      { key: 'appointments_today', label: 'Appointments today', value: appointmentsToday },
      { key: 'upcoming', label: 'Upcoming', value: upcoming },
      { key: 'patients', label: 'My patients', value: patients },
      { key: 'assigned', label: 'Assigned patients', value: assigned },
      { key: 'unread', label: 'Unread alerts', value: unread },
    ]
  }

  const [patients, appointmentsToday, revenueAgg, upcoming] = await Promise.all([
    Patient.countDocuments({ is_active: true }),
    Appointment.countDocuments({
      scheduled_at: { $gte: todayStart, $lt: todayEnd },
      status: { $in: ['scheduled', 'completed'] },
    }),
    Payment.aggregate([
      { $match: { status: 'paid', paid_at: { $gte: monthStart } } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Appointment.countDocuments({ scheduled_at: { $gte: now }, status: 'scheduled' }),
  ])

  return [
    { key: 'patients', label: 'Active patients', value: patients },
    { key: 'appointments_today', label: 'Appointments today', value: appointmentsToday },
    {
      key: 'revenue_month',
      label: 'Revenue this month',
      value: revenueAgg[0]?.total || 0,
      format: 'currency',
    },
    { key: 'upcoming', label: 'Upcoming bookings', value: upcoming },
  ]
}

async function appointmentsChart(scope) {
  const base = appointmentMatch(scope)
  const rows = []
  for (let i = 6; i >= 0; i -= 1) {
    const d = startOfDay()
    d.setDate(d.getDate() - i)
    const next = endOfDay(d)
    const count = await Appointment.countDocuments({
      ...base,
      scheduled_at: { $gte: d, $lt: next },
      status: { $in: ['scheduled', 'completed', 'cancelled'] },
    })
    rows.push({
      date: ymd(d),
      label: DOW[d.getDay()],
      count,
    })
  }
  return rows
}

async function revenueChart(scope) {
  const rows = []
  for (let i = 5; i >= 0; i -= 1) {
    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)
    monthStart.setMonth(monthStart.getMonth() - i)
    const monthEnd = new Date(monthStart)
    monthEnd.setMonth(monthEnd.getMonth() + 1)

    const match = {
      status: 'paid',
      paid_at: { $gte: monthStart, $lt: monthEnd },
    }

    if (scope.patientIds) {
      match.patient_id = { $in: scope.patientIds }
    } else if (scope.doctorId) {
      const apptIds = await Appointment.find({ doctor_id: scope.doctorId }).select('_id')
      match.appointment_id = { $in: apptIds.map((a) => a._id) }
    }

    const agg = await Payment.aggregate([
      { $match: match },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ])

    rows.push({
      month: ymd(monthStart),
      label: MON[monthStart.getMonth()],
      amount: agg[0]?.total || 0,
    })
  }
  return rows
}

async function upcomingAppointments(scope) {
  const match = {
    ...appointmentMatch(scope),
    scheduled_at: { $gte: new Date() },
    status: 'scheduled',
  }

  const rows = await Appointment.find(match)
    .sort({ scheduled_at: 1 })
    .limit(8)
    .populate('patient_id', 'full_name')
    .populate('doctor_id', 'full_name')
    .lean()

  return rows.map((a) => ({
    id: String(a._id),
    appointment_number: a.appointment_number,
    scheduled_at: a.scheduled_at,
    status: a.status,
    fee: a.fee || 0,
    patient_name: a.patient_id?.full_name || '—',
    doctor_name: a.doctor_id?.full_name || '—',
  }))
}

async function notifications(userId) {
  const rows = await Notification.find({ user_id: userId })
    .sort({ created_at: -1 })
    .limit(8)
    .lean()

  return rows.map((n) => ({
    id: String(n._id),
    title: n.title,
    body: n.body,
    is_read: Boolean(n.is_read),
    created_at: n.created_at,
  }))
}

export async function dashboardSummary(actor) {
  const scope = await scopeForActor(actor)
  const [statsRows, apptChart, revChart, upcoming, notes] = await Promise.all([
    stats(actor, scope),
    appointmentsChart(scope),
    revenueChart(scope),
    upcomingAppointments(scope),
    notifications(actor._id),
  ])

  return {
    stats: statsRows,
    appointments_chart: apptChart,
    revenue_chart: revChart,
    upcoming_appointments: upcoming,
    notifications: notes,
  }
}

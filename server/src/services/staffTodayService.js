import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { Notification } from '../models/Notification.js'
import { Payment } from '../models/Payment.js'
import { PharmacyMedicine } from '../models/PharmacyMedicine.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'
import { Patient } from '../models/Patient.js'
import { doctorAccessiblePatientIds } from './patientService.js'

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

/** Doctor desk snapshot — today's queue + pending fees for their patients. */
export async function doctorTodayBoard(actor) {
  const doctor = await Doctor.findOne({ user_id: actor._id }).select('_id full_name')
  if (!doctor) {
    const err = new Error('Doctor profile not found')
    err.status = 404
    throw err
  }

  const patientIds = await doctorAccessiblePatientIds(actor._id)
  const todayStart = startOfDay()
  const todayEnd = endOfDay()

  const [todayVisits, waitingQueue, pendingFees, pendingAmountAgg, issuedRx, unread] = await Promise.all([
    Appointment.countDocuments({
      doctor_id: doctor._id,
      status: 'scheduled',
      scheduled_at: { $gte: todayStart, $lt: todayEnd },
    }),
    Appointment.find({
      doctor_id: doctor._id,
      status: 'scheduled',
      scheduled_at: { $gte: todayStart, $lt: todayEnd },
    })
      .sort({ scheduled_at: 1 })
      .limit(12)
      .populate('patient_id', 'full_name patient_code'),
    Payment.countDocuments({ patient_id: { $in: patientIds }, status: 'pending' }),
    Payment.aggregate([
      { $match: { patient_id: { $in: patientIds }, status: 'pending' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    Prescription.countDocuments({ doctor_id: doctor._id, status: 'issued' }),
    Notification.countDocuments({ user_id: actor._id, is_read: false }),
  ])

  return {
    generated_at: new Date().toISOString(),
    role: 'doctor',
    cards: {
      today_visits: todayVisits,
      pending_fees: pendingFees,
      pending_fee_amount: Math.round(Number(pendingAmountAgg[0]?.total || 0) * 100) / 100,
      ready_to_give: issuedRx,
      unread_messages: unread,
    },
    waiting_queue: waitingQueue.map((a) => ({
      id: a._id.toString(),
      appointment_number: a.appointment_number,
      scheduled_at: a.scheduled_at,
      patient_name: a.patient_id?.full_name || '—',
      patient_code: a.patient_id?.patient_code || null,
      doctor_name: doctor.full_name,
    })),
  }
}

/** Pharmacy desk snapshot — medicine fees + dispense queue. */
export async function medicalTodayBoard(actor) {
  const todayStart = startOfDay()
  const todayEnd = endOfDay()

  const [medicinePending, pendingAmountAgg, lowStock, readyOrders, todayVisits, unread] =
    await Promise.all([
      Payment.countDocuments({ status: 'pending', pharmacy_order_id: { $ne: null } }),
      Payment.aggregate([
        { $match: { status: 'pending', pharmacy_order_id: { $ne: null } } },
        { $group: { _id: null, total: { $sum: '$amount' } } },
      ]),
      PharmacyMedicine.find({
        $expr: { $lte: ['$stock_qty', { $ifNull: ['$reorder_level', 10] }] },
      })
        .sort({ stock_qty: 1 })
        .limit(6)
        .select('name strength stock_qty reorder_level'),
      PharmacyOrder.find({ status: { $in: ['pending', 'fulfilled'] } })
        .sort({ created_at: -1 })
        .limit(8)
        .populate('patient_id', 'full_name patient_code'),
      Appointment.countDocuments({
        status: 'scheduled',
        scheduled_at: { $gte: todayStart, $lt: todayEnd },
      }),
      Notification.countDocuments({ user_id: actor._id, is_read: false }),
    ])

  return {
    generated_at: new Date().toISOString(),
    role: 'medical',
    cards: {
      pending_fees: medicinePending,
      pending_fee_amount: Math.round(Number(pendingAmountAgg[0]?.total || 0) * 100) / 100,
      low_stock_count: lowStock.length,
      ready_to_give: readyOrders.length,
      today_visits: todayVisits,
      unread_messages: unread,
    },
    low_stock: lowStock.map((m) => ({
      id: m._id.toString(),
      name: m.name,
      strength: m.strength,
      stock_qty: m.stock_qty,
      reorder_level: m.reorder_level,
    })),
    pharmacy_queue: readyOrders.map((o) => ({
      id: o._id.toString(),
      order_number: o.order_number,
      patient_name: o.patient_id?.full_name || '—',
      patient_code: o.patient_id?.patient_code || null,
      status: o.status,
      total_amount: o.total_amount,
    })),
  }
}

export async function staffTodayBoard(actor) {
  if (actor.role === 'doctor') return doctorTodayBoard(actor)
  if (actor.role === 'medical') return medicalTodayBoard(actor)
  const err = new Error('Forbidden')
  err.status = 403
  throw err
}

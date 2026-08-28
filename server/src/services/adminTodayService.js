import { Appointment } from '../models/Appointment.js'
import { ContactEnquiry } from '../models/ContactEnquiry.js'
import { GuestBookingRequest } from '../models/GuestBookingRequest.js'
import { Notification } from '../models/Notification.js'
import { Payment } from '../models/Payment.js'
import { PharmacyMedicine } from '../models/PharmacyMedicine.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'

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

/** Admin / navigator ops snapshot for “Today board”. */
export async function adminTodayBoard(actor) {
  if (!['admin', 'navigator'].includes(actor.role)) {
    const err = new Error('Forbidden')
    err.status = 403
    throw err
  }

  const todayStart = startOfDay()
  const todayEnd = endOfDay()

  const [
    pendingFees,
    unpaidAmountAgg,
    lowStock,
    unreadMessages,
    todayScheduled,
    todayWaiting,
    issuedPendingDispense,
    newContactEnquiries,
    newGuestBookings,
  ] = await Promise.all([
    Payment.countDocuments({ status: 'pending' }),
    Payment.aggregate([
      { $match: { status: 'pending' } },
      { $group: { _id: null, total: { $sum: '$amount' } } },
    ]),
    PharmacyMedicine.find({
      $expr: { $lte: ['$stock_qty', { $ifNull: ['$reorder_level', 10] }] },
    })
      .sort({ stock_qty: 1 })
      .limit(8)
      .select('name strength form stock_qty reorder_level'),
    Notification.countDocuments({ user_id: actor._id, read_at: null }),
    Appointment.countDocuments({
      status: 'scheduled',
      scheduled_at: { $gte: todayStart, $lt: todayEnd },
    }),
    Appointment.find({
      status: 'scheduled',
      scheduled_at: { $gte: todayStart, $lt: todayEnd },
    })
      .sort({ scheduled_at: 1 })
      .limit(12)
      .populate('patient_id', 'full_name patient_code')
      .populate('doctor_id', 'full_name department'),
    Prescription.countDocuments({ status: 'issued' }),
    ContactEnquiry.countDocuments({ status: 'new' }),
    GuestBookingRequest.countDocuments({ status: 'new' }),
  ])

  // Issued but not fully fulfilled — approximate queue
  const issuedIds = await Prescription.find({ status: 'issued' }).select('_id').limit(50)
  const fulfilledForIssued = await PharmacyOrder.countDocuments({
    prescription_id: { $in: issuedIds.map((p) => p._id) },
    status: { $in: ['fulfilled', 'completed', 'dispensed'] },
  })

  return {
    generated_at: new Date().toISOString(),
    cards: {
      pending_fees: pendingFees,
      pending_fee_amount: Number(unpaidAmountAgg[0]?.total || 0),
      low_stock_count: lowStock.length,
      unread_messages: unreadMessages,
      today_visits: todayScheduled,
      ready_to_give: Math.max(0, issuedIds.length - fulfilledForIssued),
      new_contact_enquiries: newContactEnquiries,
      new_guest_bookings: newGuestBookings,
    },
    low_stock: lowStock.map((m) => ({
      id: m._id.toString(),
      name: m.name,
      strength: m.strength,
      form: m.form,
      stock_qty: m.stock_qty,
      reorder_level: m.reorder_level,
    })),
    waiting_queue: todayWaiting.map((a) => ({
      id: a._id.toString(),
      appointment_number: a.appointment_number,
      scheduled_at: a.scheduled_at,
      patient_name: a.patient_id?.full_name || '—',
      patient_code: a.patient_id?.patient_code || null,
      doctor_name: a.doctor_id?.full_name || '—',
      department: a.doctor_id?.department || null,
    })),
  }
}

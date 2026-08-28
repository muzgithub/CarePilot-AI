import mongoose from 'mongoose'
import { Payment } from '../models/Payment.js'

/** Batch payment status for appointments / pharmacy orders. */
export async function paymentStatusMap({ appointmentIds = [], pharmacyOrderIds = [] } = {}) {
  const apptObjIds = appointmentIds.filter((id) => mongoose.isValidObjectId(id)).map((id) => id)
  const orderObjIds = pharmacyOrderIds.filter((id) => mongoose.isValidObjectId(id)).map((id) => id)

  const filter = { $or: [] }
  if (apptObjIds.length) filter.$or.push({ appointment_id: { $in: apptObjIds } })
  if (orderObjIds.length) filter.$or.push({ pharmacy_order_id: { $in: orderObjIds } })
  if (!filter.$or.length) return { by_appointment: {}, by_pharmacy_order: {} }

  const rows = await Payment.find(filter).sort({ updated_at: -1, created_at: -1 })

  const by_appointment = {}
  const by_pharmacy_order = {}

  for (const row of rows) {
    const mapped = {
      status: row.status,
      amount: Math.round(Number(row.amount || 0) * 100) / 100,
      payment_number: row.payment_number,
      payment_channel: row.payment_channel || 'simulated',
      paid_at: row.paid_at,
    }
    if (row.appointment_id) {
      const key = row.appointment_id.toString()
      if (!by_appointment[key] || row.status === 'paid') by_appointment[key] = mapped
    }
    if (row.pharmacy_order_id) {
      const key = row.pharmacy_order_id.toString()
      if (!by_pharmacy_order[key] || row.status === 'paid') by_pharmacy_order[key] = mapped
    }
  }

  return { by_appointment, by_pharmacy_order }
}

export function feeBadgeFromStatus(paymentInfo, feeAmount = 0) {
  if (!feeAmount || feeAmount <= 0) return { label: 'No fee', tone: 'muted' }
  if (!paymentInfo) return { label: 'Fee pending', tone: 'amber' }
  if (paymentInfo.status === 'paid') return { label: 'Paid', tone: 'teal' }
  if (paymentInfo.status === 'failed') return { label: 'Failed', tone: 'rose' }
  return { label: 'Fee pending', tone: 'amber' }
}

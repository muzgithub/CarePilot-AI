import mongoose from 'mongoose'
import { Appointment } from '../models/Appointment.js'
import { Patient } from '../models/Patient.js'
import { Payment } from '../models/Payment.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { deliverToUser } from './notificationService.js'
import { createPaymentPayToken, publicPayUrl } from '../utils/paymentPayToken.js'
import { env } from '../config/env.js'

/** Create a signed one-click pay link for a pending bill. */
export async function createPayLinkForPayment(paymentId) {
  if (!mongoose.isValidObjectId(paymentId)) return null
  const row = await Payment.findById(paymentId)
  if (!row || row.status !== 'pending') return null
  const token = createPaymentPayToken({
    patient_id: row.patient_id.toString(),
    appointment_id: row.appointment_id?.toString() || null,
    pharmacy_order_id: row.pharmacy_order_id?.toString() || null,
    payment_id: row._id.toString(),
  })
  return { token, url: publicPayUrl(token), expires_hours: 168 }
}

export async function resolvePublicPayBill(tokenData) {
  let payment = null
  if (tokenData.pay && mongoose.isValidObjectId(tokenData.pay)) {
    payment = await Payment.findById(tokenData.pay)
  } else if (tokenData.aid && mongoose.isValidObjectId(tokenData.aid)) {
    payment = await Payment.findOne({ appointment_id: tokenData.aid, status: 'pending' }).sort({
      created_at: -1,
    })
  } else if (tokenData.oid && mongoose.isValidObjectId(tokenData.oid)) {
    payment = await Payment.findOne({ pharmacy_order_id: tokenData.oid, status: 'pending' }).sort({
      created_at: -1,
    })
  }
  if (!payment || payment.status !== 'pending') {
    const err = new Error('Bill not found or already paid')
    err.status = 404
    throw err
  }

  const patient = await Patient.findById(payment.patient_id)
  let description = payment.payment_number
  if (payment.appointment_id) {
    const appt = await Appointment.findById(payment.appointment_id).select('appointment_number')
    description = `Doctor fee · ${appt?.appointment_number || payment.payment_number}`
  } else if (payment.pharmacy_order_id) {
    const order = await PharmacyOrder.findById(payment.pharmacy_order_id).select('order_number')
    description = `Medicine fee · ${order?.order_number || payment.payment_number}`
  }

  return {
    payment_id: payment._id.toString(),
    payment_number: payment.payment_number,
    amount: Math.round(Number(payment.amount || 0) * 100) / 100,
    description,
    patient_name: patient?.full_name || 'Patient',
    patient_email: patient?.email || null,
    patient_phone: patient?.phone || null,
    appointment_id: payment.appointment_id?.toString() || null,
    pharmacy_order_id: payment.pharmacy_order_id?.toString() || null,
    status: payment.status,
  }
}

/** Email receipt summary after successful payment. */
export async function emailPaymentReceipt(payment) {
  if (!payment?.patient_user_id) return
  await deliverToUser({
    user_id: payment.patient_user_id,
    channel: 'in_app',
    title: 'Payment receipt',
    body: `Payment of ₹${Number(payment.amount || 0).toFixed(2)} received (${payment.payment_number}). Download your invoice PDF from the receipt page.`,
    priority: 'normal',
    also_email: true,
    cta_url: `/app/payments/${payment.id}/success`,
    cta_label: 'View receipt & invoice',
  })
}

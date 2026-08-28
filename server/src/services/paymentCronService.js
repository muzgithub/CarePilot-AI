import { Appointment } from '../models/Appointment.js'
import { Payment } from '../models/Payment.js'
import { Patient } from '../models/Patient.js'
import { deliverToUser } from './notificationService.js'
import { createPayLinkForPayment } from './paymentPayLinkService.js'

const reminded = new Set()

/** Remind patients 24h+ after visit if doctor fee still pending. Runs hourly. */
export async function runPaymentReminderCron() {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const visits = await Appointment.find({
    status: 'completed',
    completed_at: { $lte: cutoff },
    fee: { $gt: 0 },
  })
    .sort({ completed_at: 1 })
    .limit(40)

  let sent = 0
  for (const visit of visits) {
    const pending = await Payment.findOne({
      appointment_id: visit._id,
      status: 'pending',
    })
    if (!pending) continue

    const key = String(pending._id)
    if (reminded.has(key)) continue

    const patient = await Patient.findById(visit.patient_id).select('user_id full_name')
    if (!patient?.user_id) continue

    const link = await createPayLinkForPayment(pending._id.toString())
    const amount = Number(pending.amount || 0).toFixed(2)

    await deliverToUser({
      user_id: patient.user_id,
      channel: 'in_app',
      title: 'Doctor fee reminder',
      body: `Your visit fee of ₹${amount} is still pending.${link?.url ? ` Pay online: ${link.url}` : ' Open Payments to pay.'}`,
      priority: 'urgent',
      also_email: true,
      cta_url: link?.url || '/app/payments',
      cta_label: 'Pay now',
    })

    reminded.add(key)
    sent += 1
  }

  if (reminded.size > 500) reminded.clear()
  return { sent }
}

/** Notify when patient has multiple pending bills (combined pay nudge). */
export async function notifyCombinedPayNudge(patientUserId, patientName) {
  if (!patientUserId) return
  const patient = await Patient.findOne({ user_id: patientUserId }).select('_id')
  if (!patient) return

  const pending = await Payment.find({ patient_id: patient._id, status: 'pending' })
  if (pending.length < 2) return

  const total = pending.reduce((s, p) => s + Number(p.amount || 0), 0)
  await deliverToUser({
    user_id: patientUserId,
    channel: 'in_app',
    title: 'Combined payment available',
    body: `You have ${pending.length} unpaid bills totalling ₹${total.toFixed(2)}. Pay all in one checkout.`,
    priority: 'normal',
    also_email: true,
    cta_url: '/app/payments',
    cta_label: `Pay combined ₹${total.toFixed(2)}`,
  })
}

import crypto from 'crypto'
import { PaymentCheckout } from '../models/PaymentCheckout.js'
import { User } from '../models/User.js'
import { verifyPaymentGateway } from './paymentService.js'
import { auditFromPayment } from './paymentAuditService.js'
import { env } from '../config/env.js'

/** Handle Razorpay webhook — reconciles if browser closed before verify. */
export async function handleRazorpayWebhook(rawBody, signature) {
  const secret = env.razorpayWebhookSecret || env.razorpayKeySecret || ''
  if (!secret || !signature) {
    const err = new Error('Webhook not configured')
    err.status = 400
    throw err
  }

  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex')
  if (expected !== signature) {
    const err = new Error('Invalid webhook signature')
    err.status = 400
    throw err
  }

  let payload
  try {
    payload = JSON.parse(rawBody.toString('utf8'))
  } catch {
    const err = new Error('Invalid JSON')
    err.status = 400
    throw err
  }

  const event = payload.event
  const paymentEntity = payload.payload?.payment?.entity
  const orderEntity = payload.payload?.order?.entity

  if (event !== 'payment.captured' && event !== 'order.paid') {
    return { handled: false, event }
  }

  const orderId = paymentEntity?.order_id || orderEntity?.id
  const paymentId = paymentEntity?.id
  if (!orderId || !paymentId) return { handled: false, reason: 'missing ids' }

  const session = await PaymentCheckout.findOne({ razorpay_order_id: orderId })
  if (!session || session.status === 'paid') {
    return { handled: true, already: true }
  }

  const systemUser =
    (await User.findOne({ email: 'admin@carepilot.local' })) ||
    (await User.findOne({ role: 'admin' }))
  if (!systemUser) return { handled: false, reason: 'no system user' }

  const sig = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(`${orderId}|${paymentId}`)
    .digest('hex')

  const result = await verifyPaymentGateway(
    {
      razorpay_order_id: orderId,
      razorpay_payment_id: paymentId,
      razorpay_signature: sig,
      method: paymentEntity?.method || 'upi',
    },
    systemUser,
  )

  const payment = result?.payment || result?.payments?.[0]
  if (payment) {
    await auditFromPayment(payment, 'razorpay_webhook', systemUser, {
      gateway_order_id: orderId,
      gateway_payment_id: paymentId,
      note: `Webhook ${event}`,
    })
  }

  return { handled: true, event, payment_id: payment?.id || null }
}

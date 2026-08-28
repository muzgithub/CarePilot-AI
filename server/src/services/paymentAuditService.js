import { PaymentAuditLog } from '../models/PaymentAuditLog.js'

export async function logPaymentAudit(entry) {
  try {
    await PaymentAuditLog.create(entry)
  } catch (err) {
    console.warn('[payment-audit] log failed:', err.message)
  }
}

export async function auditFromPayment(payment, action, actor, extra = {}) {
  if (!payment?.id) return
  await logPaymentAudit({
    payment_id: payment.id,
    payment_number: payment.payment_number,
    patient_id: payment.patient_id,
    action,
    amount: Number(payment.amount || 0),
    method: payment.method || null,
    payment_channel: payment.payment_channel || null,
    received_by_user_id: payment.received_by_user_id || actor?._id || null,
    received_by_name: payment.received_by_name || actor?.full_name || null,
    received_by_role: payment.received_by_role || actor?.role || null,
    gateway_order_id: payment.gateway_order_id || extra.gateway_order_id || null,
    gateway_payment_id: payment.gateway_payment_id || extra.gateway_payment_id || null,
    note: payment.manual_note || extra.note || null,
    ip_address: extra.ip_address || null,
    meta: extra.meta || null,
  })
}

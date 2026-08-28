import mongoose from 'mongoose'

const paymentAuditLogSchema = new mongoose.Schema(
  {
    payment_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', required: true, index: true },
    payment_number: { type: String, required: true, index: true },
    patient_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    action: {
      type: String,
      enum: ['manual_collect', 'razorpay_verify', 'razorpay_webhook', 'simulated', 'guest_pay'],
      required: true,
      index: true,
    },
    amount: { type: Number, required: true },
    method: { type: String, default: null },
    payment_channel: { type: String, default: null },
    received_by_user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null, index: true },
    received_by_name: { type: String, default: null },
    received_by_role: { type: String, default: null },
    gateway_order_id: { type: String, default: null },
    gateway_payment_id: { type: String, default: null },
    note: { type: String, default: null },
    ip_address: { type: String, default: null },
    meta: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: false } },
)

paymentAuditLogSchema.index({ created_at: -1 })
paymentAuditLogSchema.index({ received_by_user_id: 1, created_at: -1 })

export const PaymentAuditLog = mongoose.model('PaymentAuditLog', paymentAuditLogSchema)

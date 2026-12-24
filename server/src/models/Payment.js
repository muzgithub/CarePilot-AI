import mongoose from 'mongoose'

const paymentSchema = new mongoose.Schema(
  {
    payment_number: { type: String, required: true, unique: true, index: true },
    patient_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    appointment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
      index: true,
    },
    pharmacy_order_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PharmacyOrder',
      default: null,
      index: true,
    },
    amount: { type: Number, required: true, min: 0 },
    method: {
      type: String,
      enum: ['upi', 'card', 'cash'],
      default: 'upi',
    },
    reference: { type: String, default: null },
    status: {
      type: String,
      enum: ['pending', 'paid', 'failed'],
      default: 'pending',
      index: true,
    },
    created_by_user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    paid_at: { type: Date, default: null },
    notes: { type: String, default: null },
    /** Links multiple payments from one combined checkout */
    batch_group_id: { type: String, default: null, index: true },
    payment_channel: {
      type: String,
      enum: ['simulated', 'razorpay', 'manual'],
      default: 'simulated',
      index: true,
    },
    received_by_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    gateway_order_id: { type: String, default: null, index: true },
    gateway_payment_id: { type: String, default: null },
    manual_note: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

paymentSchema.index({ status: 1, appointment_id: 1 })
paymentSchema.index({ status: 1, pharmacy_order_id: 1 })

paymentSchema.statics.nextNumber = async function nextNumber(when = new Date()) {
  const y = when.getFullYear()
  const m = String(when.getMonth() + 1).padStart(2, '0')
  const d = String(when.getDate()).padStart(2, '0')
  const prefix = `PAY-${y}${m}${d}-`
  const last = await this.findOne({ payment_number: new RegExp(`^${prefix}`) })
    .sort({ payment_number: -1 })
    .select('payment_number')
  let seq = 1
  if (last?.payment_number) {
    const mSeq = last.payment_number.match(/-(\d+)$/)
    if (mSeq) seq = Number(mSeq[1]) + 1
  }
  return `${prefix}${String(seq).padStart(4, '0')}`
}

paymentSchema.index({ status: 1, patient_id: 1 })
paymentSchema.index({ appointment_id: 1, status: 1 })
paymentSchema.index({ pharmacy_order_id: 1, status: 1 })

export const Payment = mongoose.model('Payment', paymentSchema)

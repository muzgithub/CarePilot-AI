import mongoose from 'mongoose'

const paymentCheckoutSchema = new mongoose.Schema(
  {
    razorpay_order_id: { type: String, required: true, unique: true, index: true },
    patient_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    items: [
      {
        appointment_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
        pharmacy_order_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PharmacyOrder', default: null },
        amount: { type: Number, required: true },
        label: { type: String, default: null },
      },
    ],
    total_amount: { type: Number, required: true },
    total_paise: { type: Number, required: true },
    batch_group_id: { type: String, default: null },
    created_by_user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['created', 'paid', 'failed'],
      default: 'created',
      index: true,
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

export const PaymentCheckout = mongoose.model('PaymentCheckout', paymentCheckoutSchema)

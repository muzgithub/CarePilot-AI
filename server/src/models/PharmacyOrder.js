import mongoose from 'mongoose'

const orderItemSchema = new mongoose.Schema(
  {
    medicine_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PharmacyMedicine', required: true },
    medicine_name: { type: String, required: true },
    quantity: { type: Number, required: true, min: 1 },
    unit_price: { type: Number, default: 0 },
    line_total: { type: Number, default: 0 },
  },
  { _id: false },
)

const pharmacyOrderSchema = new mongoose.Schema(
  {
    order_number: { type: String, required: true, unique: true, index: true },
    patient_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    prescription_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Prescription',
      default: null,
      index: true,
    },
    created_by_user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['pending', 'fulfilled', 'cancelled'],
      default: 'pending',
      index: true,
    },
    items: { type: [orderItemSchema], default: [] },
    total_amount: { type: Number, default: 0 },
    fulfilled_at: { type: Date, default: null },
    notes: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

pharmacyOrderSchema.statics.nextNumber = async function nextNumber(when = new Date()) {
  const y = when.getFullYear()
  const m = String(when.getMonth() + 1).padStart(2, '0')
  const d = String(when.getDate()).padStart(2, '0')
  const prefix = `PO-${y}${m}${d}-`
  const count = await this.countDocuments({ order_number: new RegExp(`^${prefix}`) })
  return `${prefix}${String(count + 1).padStart(4, '0')}`
}

export const PharmacyOrder = mongoose.model('PharmacyOrder', pharmacyOrderSchema)

import mongoose from 'mongoose'

const stockRequestSchema = new mongoose.Schema(
  {
    request_number: { type: String, required: true, unique: true, index: true },
    requested_by_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    request_type: {
      type: String,
      enum: ['restock', 'new_medicine'],
      required: true,
    },
    medicine_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PharmacyMedicine', default: null },
    medicine_name: { type: String, required: true },
    form: { type: String, default: 'Tablet' },
    strength: { type: String, default: null },
    quantity: { type: Number, required: true, min: 1, max: 99999 },
    unit_price: { type: Number, default: null },
    notes: { type: String, default: null },
    admin_notes: { type: String, default: null },
    status: {
      type: String,
      enum: ['pending', 'approved', 'rejected', 'cancelled'],
      default: 'pending',
      index: true,
    },
    reviewed_by_user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewed_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

stockRequestSchema.statics.nextNumber = async function nextNumber(when = new Date()) {
  const y = when.getFullYear()
  const m = String(when.getMonth() + 1).padStart(2, '0')
  const d = String(when.getDate()).padStart(2, '0')
  const prefix = `SR-${y}${m}${d}-`
  const count = await this.countDocuments({ request_number: new RegExp(`^${prefix}`) })
  return `${prefix}${String(count + 1).padStart(4, '0')}`
}

export const StockRequest = mongoose.model('StockRequest', stockRequestSchema)

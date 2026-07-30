import mongoose from 'mongoose'

const prescriptionItemSchema = new mongoose.Schema(
  {
    medicine_id: { type: mongoose.Schema.Types.ObjectId, ref: 'PharmacyMedicine', default: null },
    medicine_name: { type: String, required: true },
    dosage: { type: String, required: true },
    frequency: { type: String, required: true },
    duration: { type: String, required: true },
    instructions: { type: String, default: null },
    quantity: { type: Number, default: 1, min: 1, max: 999 },
    sort_order: { type: Number, default: 0 },
  },
  { _id: false },
)

const prescriptionSchema = new mongoose.Schema(
  {
    prescription_number: { type: String, required: true, unique: true, index: true },
    patient_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    doctor_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true, index: true },
    appointment_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    status: {
      type: String,
      enum: ['draft', 'issued', 'cancelled'],
      default: 'draft',
      index: true,
    },
    notes: { type: String, default: null },
    items: { type: [prescriptionItemSchema], default: [] },
    explanation: { type: mongoose.Schema.Types.Mixed, default: null },
    explanation_source: {
      type: String,
      enum: ['gemini', 'rules', 'none'],
      default: 'none',
    },
    explanation_generated_at: { type: Date, default: null },
    issued_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

prescriptionSchema.statics.nextNumber = async function nextNumber(when = new Date()) {
  const y = when.getFullYear()
  const m = String(when.getMonth() + 1).padStart(2, '0')
  const d = String(when.getDate()).padStart(2, '0')
  const prefix = `RX-${y}${m}${d}-`
  const count = await this.countDocuments({ prescription_number: new RegExp(`^${prefix}`) })
  return `${prefix}${String(count + 1).padStart(4, '0')}`
}

export const Prescription = mongoose.model('Prescription', prescriptionSchema)

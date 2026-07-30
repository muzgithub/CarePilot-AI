import mongoose from 'mongoose'

const followUpSchema = new mongoose.Schema(
  {
    reminder_number: { type: String, required: true, unique: true, index: true },
    patient_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    type: {
      type: String,
      enum: ['medicine', 'appointment', 'revisit'],
      required: true,
      index: true,
    },
    title: { type: String, required: true },
    message: { type: String, default: null },
    due_at: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    prescription_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Prescription', default: null },
    appointment_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    medicine_name: { type: String, default: null },
    dosage: { type: String, default: null },
    frequency: { type: String, default: null },
    created_by_user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    completed_at: { type: Date, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

followUpSchema.statics.nextNumber = async function nextNumber(when = new Date()) {
  const y = when.getFullYear()
  const m = String(when.getMonth() + 1).padStart(2, '0')
  const d = String(when.getDate()).padStart(2, '0')
  const prefix = `FU-${y}${m}${d}-`
  const last = await this.findOne({ reminder_number: new RegExp(`^${prefix}`) })
    .sort({ reminder_number: -1 })
    .select('reminder_number')
  let seq = 1
  if (last?.reminder_number) {
    const mSeq = last.reminder_number.match(/-(\d+)$/)
    if (mSeq) seq = Number(mSeq[1]) + 1
  }
  return `${prefix}${String(seq).padStart(4, '0')}`
}

export const FollowUp = mongoose.model('FollowUp', followUpSchema)

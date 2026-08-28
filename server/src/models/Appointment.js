import mongoose from 'mongoose'

const appointmentSchema = new mongoose.Schema(
  {
    appointment_number: { type: String, required: true, unique: true, index: true },
    patient_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    doctor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
      index: true,
    },
    booked_by_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    health_interview_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthInterview',
      default: null,
      index: true,
    },
    scheduled_at: { type: Date, required: true, index: true },
    status: {
      type: String,
      enum: ['scheduled', 'completed', 'cancelled', 'no_show'],
      default: 'scheduled',
      index: true,
    },
    fee: { type: Number, default: 0 },
    notes: { type: String, default: null },
    completed_at: { type: Date, default: null },
    discussion_raw: { type: String, default: null },
    discussion_summary: { type: String, default: null },
    summary_source: {
      type: String,
      enum: ['gemini', 'groq', 'rules', 'manual', 'none'],
      default: 'none',
    },
    summary_generated_at: { type: Date, default: null },
    suggested_revisit_on: { type: Date, default: null },
    revisit_notes: { type: String, default: null },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
)

appointmentSchema.index({ doctor_id: 1, scheduled_at: 1, status: 1 })

appointmentSchema.statics.nextAppointmentNumber = async function nextAppointmentNumber(when = new Date()) {
  const y = when.getFullYear()
  const m = String(when.getMonth() + 1).padStart(2, '0')
  const d = String(when.getDate()).padStart(2, '0')
  const prefix = `CP-${y}${m}${d}-`
  const count = await this.countDocuments({
    appointment_number: new RegExp(`^${prefix}`),
  })
  return `${prefix}${String(count + 1).padStart(4, '0')}`
}

export const Appointment = mongoose.model('Appointment', appointmentSchema)

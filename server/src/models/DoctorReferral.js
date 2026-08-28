import mongoose from 'mongoose'

/**
 * Doctor A suggests Doctor B for a patient after a visit (referral).
 * Referred doctor may see prior doctors' reports only when this exists.
 */
const doctorReferralSchema = new mongoose.Schema(
  {
    patient_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    from_doctor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
      index: true,
    },
    to_doctor_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Doctor',
      required: true,
      index: true,
    },
    source_appointment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    health_interview_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthInterview',
      default: null,
    },
    reason: { type: String, default: null },
    department: { type: String, default: null },
    status: {
      type: String,
      enum: ['suggested', 'booked', 'cancelled'],
      default: 'suggested',
      index: true,
    },
    booked_appointment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Appointment',
      default: null,
    },
    created_by_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

doctorReferralSchema.index({ patient_id: 1, to_doctor_id: 1, status: 1 })

export const DoctorReferral = mongoose.model('DoctorReferral', doctorReferralSchema)

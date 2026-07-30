import mongoose from 'mongoose'

const assignmentSchema = new mongoose.Schema(
  {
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
    health_interview_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthInterview',
      default: null,
      index: true,
    },
    recommended_department: { type: String, default: null },
    notes: { type: String, default: null },
    status: {
      type: String,
      enum: ['active', 'released', 'completed'],
      default: 'active',
      index: true,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
)

assignmentSchema.index({ patient_id: 1, doctor_id: 1, status: 1 })

export const Assignment = mongoose.model('Assignment', assignmentSchema)

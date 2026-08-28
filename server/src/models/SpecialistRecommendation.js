import mongoose from 'mongoose'

const specialistRecommendationSchema = new mongoose.Schema(
  {
    health_interview_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthInterview',
      required: true,
      unique: true,
      index: true,
    },
    patient_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Patient',
      required: true,
      index: true,
    },
    created_by_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    department: { type: String, required: true },
    priority: {
      type: String,
      enum: ['routine', 'soon', 'urgent'],
      required: true,
    },
    reason: { type: String, required: true },
    disclaimer: { type: String, required: true },
    source: {
      type: String,
      enum: ['gemini', 'groq', 'rules'],
      required: true,
    },
    raw_response: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
)

specialistRecommendationSchema.methods.toPublicJSON = function toPublicJSON() {
  const raw = this.raw_response && typeof this.raw_response === 'object' ? this.raw_response : {}
  return {
    id: this._id.toString(),
    health_interview_id: this.health_interview_id.toString(),
    patient_id: this.patient_id.toString(),
    created_by_user_id: this.created_by_user_id.toString(),
    department: this.department,
    priority: this.priority,
    reason: this.reason,
    disclaimer: this.disclaimer,
    source: this.source,
    gemini_error: raw.gemini_error || null,
    gemini_model: raw.gemini_model || null,
    created_at: this.created_at,
    updated_at: this.updated_at,
  }
}

export const SpecialistRecommendation = mongoose.model(
  'SpecialistRecommendation',
  specialistRecommendationSchema,
)

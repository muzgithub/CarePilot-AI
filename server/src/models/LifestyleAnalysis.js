import mongoose from 'mongoose'

const lifestyleAnalysisSchema = new mongoose.Schema(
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
    analyzed_by_user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    overall_score: { type: Number, required: true },
    overall_band: {
      type: String,
      enum: ['good', 'fair', 'needs_attention'],
      required: true,
    },
    factors: { type: Array, default: [] },
    insights: { type: Array, default: [] },
    recommendations: { type: Array, default: [] },
    summary_text: { type: String, default: '' },
    source: {
      type: String,
      enum: ['gemini', 'groq', 'rules'],
      default: 'rules',
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
)

lifestyleAnalysisSchema.methods.toPublicJSON = function toPublicJSON(disclaimer) {
  return {
    id: this._id.toString(),
    health_interview_id: this.health_interview_id.toString(),
    patient_id: this.patient_id.toString(),
    analyzed_by_user_id: this.analyzed_by_user_id.toString(),
    overall_score: this.overall_score,
    overall_band: this.overall_band,
    factors: this.factors,
    insights: this.insights,
    recommendations: this.recommendations,
    summary_text: this.summary_text,
    source: this.source || 'rules',
    disclaimer,
    created_at: this.created_at,
    updated_at: this.updated_at,
  }
}

export const LifestyleAnalysis = mongoose.model('LifestyleAnalysis', lifestyleAnalysisSchema)

import mongoose from 'mongoose'

const healthInterviewSchema = new mongoose.Schema(
  {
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
    symptoms: { type: String, required: true },
    symptom_duration: { type: String, required: true },
    allergies: { type: String, default: 'None reported' },
    medical_history: { type: String, default: 'None reported' },
    current_medicines: { type: String, default: 'None reported' },
    diet: { type: String, default: 'Not provided' },
    exercise: { type: String, default: 'Not provided' },
    sleep_hours: { type: Number, default: null },
    water_intake_liters: { type: Number, default: null },
    smoking: {
      type: String,
      enum: ['no', 'occasional', 'daily'],
      default: 'no',
    },
    alcohol: {
      type: String,
      enum: ['no', 'occasional', 'frequent'],
      default: 'no',
    },
    stress_level: {
      type: String,
      enum: ['low', 'moderate', 'high'],
      default: 'moderate',
    },
    coordinator_summary: { type: String, default: '' },
    status: {
      type: String,
      enum: ['submitted', 'reviewed', 'routed'],
      default: 'submitted',
      index: true,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
)

healthInterviewSchema.methods.toPublicJSON = function toPublicJSON(patient = null) {
  return {
    id: this._id.toString(),
    patient_id: this.patient_id.toString(),
    patient_name: patient?.full_name ?? null,
    patient_code: patient?.patient_code ?? null,
    patient_user_id: patient?.user_id ? patient.user_id.toString() : null,
    created_by_user_id: this.created_by_user_id.toString(),
    symptoms: this.symptoms,
    symptom_duration: this.symptom_duration,
    allergies: this.allergies,
    medical_history: this.medical_history,
    current_medicines: this.current_medicines,
    diet: this.diet,
    exercise: this.exercise,
    sleep_hours: this.sleep_hours == null ? null : Number(this.sleep_hours),
    water_intake_liters: this.water_intake_liters == null ? null : Number(this.water_intake_liters),
    smoking: this.smoking,
    alcohol: this.alcohol,
    stress_level: this.stress_level,
    coordinator_summary: this.coordinator_summary,
    status: this.status,
    created_at: this.created_at,
    updated_at: this.updated_at,
  }
}

export const HealthInterview = mongoose.model('HealthInterview', healthInterviewSchema)

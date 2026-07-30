import mongoose from 'mongoose'

const medicalReportSchema = new mongoose.Schema(
  {
    patient_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true, index: true },
    uploaded_by_user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    title: { type: String, required: true },
    file_name: { type: String, default: null },
    stored_path: { type: String, default: null },
    mime_type: { type: String, default: null },
    status: {
      type: String,
      enum: ['uploaded', 'processed', 'failed'],
      default: 'uploaded',
      index: true,
    },
    extracted_text: { type: String, default: null },
    summary_text: { type: String, default: null },
    summary_source: {
      type: String,
      enum: ['gemini', 'rules', 'none'],
      default: 'none',
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

export const MedicalReport = mongoose.model('MedicalReport', medicalReportSchema)

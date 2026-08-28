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
      enum: ['gemini', 'groq', 'rules', 'none'],
      default: 'none',
    },
    extraction_source: {
      type: String,
      enum: ['local', 'gemini', 'groq', 'rules', 'none'],
      default: 'none',
    },
    lab_items: {
      type: [
        {
          test_name: { type: String, required: true },
          value: { type: String, default: '' },
          unit: { type: String, default: '' },
          reference_range: { type: String, default: '' },
          flag: {
            type: String,
            enum: ['normal', 'high', 'low', 'unknown'],
            default: 'unknown',
          },
        },
      ],
      default: [],
    },
    unavailable_tests: {
      type: [
        {
          test_name: { type: String, required: true },
          reason: { type: String, default: 'unreadable' },
        },
      ],
      default: [],
    },
    /** OCR-detected bill amount matched to a payment record */
    matched_payment_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Payment',
      default: null,
      index: true,
    },
    detected_amount: { type: Number, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

export const MedicalReport = mongoose.model('MedicalReport', medicalReportSchema)

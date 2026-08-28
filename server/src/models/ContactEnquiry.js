import mongoose from 'mongoose'

const contactEnquirySchema = new mongoose.Schema(
  {
    full_name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: null, trim: true, lowercase: true },
    message: { type: String, required: true, trim: true },
    lang: { type: String, default: 'en', trim: true },
    status: {
      type: String,
      enum: ['new', 'read', 'closed'],
      default: 'new',
      index: true,
    },
    admin_notes: { type: String, default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

contactEnquirySchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    full_name: this.full_name,
    phone: this.phone,
    email: this.email,
    message: this.message,
    lang: this.lang,
    status: this.status,
    admin_notes: this.admin_notes,
    created_at: this.created_at,
    updated_at: this.updated_at,
  }
}

export const ContactEnquiry = mongoose.model('ContactEnquiry', contactEnquirySchema)

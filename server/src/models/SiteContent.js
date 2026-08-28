import mongoose from 'mongoose'

const siteContentSchema = new mongoose.Schema(
  {
    lang: {
      type: String,
      required: true,
      enum: ['en', 'hi', 'ta'],
      unique: true,
      index: true,
    },
    content: { type: mongoose.Schema.Types.Mixed, required: true },
    updated_by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

export const SiteContent = mongoose.model('SiteContent', siteContentSchema)

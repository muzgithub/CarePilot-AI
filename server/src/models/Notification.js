import mongoose from 'mongoose'

const notificationSchema = new mongoose.Schema(
  {
    user_id: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    channel: {
      type: String,
      enum: ['toast', 'email', 'sms', 'in_app'],
      default: 'in_app',
      index: true,
    },
    recipient: { type: String, default: null },
    delivery_status: {
      type: String,
      enum: ['queued', 'sent', 'failed'],
      default: 'sent',
    },
    mock_preview: { type: String, default: null },
    priority: {
      type: String,
      enum: ['normal', 'urgent'],
      default: 'normal',
    },
    is_read: { type: Boolean, default: false, index: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

notificationSchema.index({ user_id: 1, is_read: 1, created_at: -1 })

export const Notification = mongoose.model('Notification', notificationSchema)

import mongoose from 'mongoose'

const guestBookingSchema = new mongoose.Schema(
  {
    full_name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: null, trim: true, lowercase: true },
    department: { type: String, required: true, trim: true },
    preferred_date: { type: String, default: null },
    message: { type: String, default: null },
    status: {
      type: String,
      enum: ['new', 'contacted', 'booked', 'closed'],
      default: 'new',
      index: true,
    },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

guestBookingSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    full_name: this.full_name,
    phone: this.phone,
    email: this.email,
    department: this.department,
    preferred_date: this.preferred_date,
    message: this.message,
    status: this.status,
    created_at: this.created_at,
    updated_at: this.updated_at,
  }
}

export const GuestBookingRequest = mongoose.model('GuestBookingRequest', guestBookingSchema)

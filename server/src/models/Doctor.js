import mongoose from 'mongoose'

export const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
]

const workingHourSchema = new mongoose.Schema(
  {
    day_of_week: { type: String, enum: WEEKDAYS, required: true },
    start_time: { type: String, default: '09:00' },
    end_time: { type: String, default: '17:00' },
    is_available: { type: Boolean, default: true },
  },
  { _id: false },
)

export function defaultWorkingHours() {
  return WEEKDAYS.map((day) => ({
    day_of_week: day,
    start_time: '09:00',
    end_time: '17:00',
    is_available: !['saturday', 'sunday'].includes(day),
  }))
}

const doctorSchema = new mongoose.Schema(
  {
    doctor_code: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    full_name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true, index: true },
    phone: { type: String, default: null },
    department: { type: String, required: true, trim: true },
    specialization: { type: String, required: true, trim: true },
    consultation_fee: { type: Number, default: 500, min: 0 },
    bio: { type: String, default: null },
    photo_updated_at: { type: Date, default: null },
    demo_photo_seeded: { type: Boolean, default: false },
    is_active: { type: Boolean, default: true, index: true },
    working_hours: {
      type: [workingHourSchema],
      default: defaultWorkingHours,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
)

doctorSchema.statics.nextDoctorCode = async function nextDoctorCode() {
  const count = await this.countDocuments()
  return `DOC-${String(count + 1).padStart(4, '0')}`
}

doctorSchema.methods.toPublicJSON = function toPublicJSON({ withHours = true } = {}) {
  const payload = {
    id: this._id.toString(),
    doctor_code: this.doctor_code,
    user_id: this.user_id ? this.user_id.toString() : null,
    has_login: Boolean(this.user_id),
    full_name: this.full_name,
    email: this.email,
    phone: this.phone,
    department: this.department,
    specialization: this.specialization,
    consultation_fee: Number(this.consultation_fee),
    bio: this.bio,
    photo_url: this.photo_updated_at
      ? `/api/public/doctors/${this._id}/photo?v=${new Date(this.photo_updated_at).getTime()}`
      : null,
    is_active: Boolean(this.is_active),
    created_at: this.created_at,
    updated_at: this.updated_at,
  }
  if (withHours) {
    payload.working_hours = (this.working_hours || defaultWorkingHours()).map((h) => ({
      day_of_week: h.day_of_week,
      start_time: String(h.start_time).slice(0, 5),
      end_time: String(h.end_time).slice(0, 5),
      is_available: Boolean(h.is_available),
    }))
  }
  return payload
}

export const Doctor = mongoose.model('Doctor', doctorSchema)

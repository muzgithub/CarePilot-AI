import mongoose from 'mongoose'

export const BLOOD_GROUPS = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'unknown']
export const GENDERS = ['male', 'female', 'other', 'unspecified']

const patientSchema = new mongoose.Schema(
  {
    patient_code: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    user_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
      index: true,
    },
    full_name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true, unique: true, index: true },
    phone: { type: String, default: null },
    date_of_birth: { type: Date, default: null },
    gender: {
      type: String,
      enum: GENDERS,
      default: 'unspecified',
    },
    blood_group: {
      type: String,
      enum: BLOOD_GROUPS,
      default: 'unknown',
    },
    address: { type: String, default: null },
    allergies: { type: String, default: null },
    medical_history: { type: String, default: null },
    is_active: { type: Boolean, default: true },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
)

patientSchema.statics.nextPatientCode = async function nextPatientCode() {
  const count = await this.countDocuments()
  return `PAT-${String(count + 1).padStart(4, '0')}`
}

patientSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    patient_code: this.patient_code,
    user_id: this.user_id ? this.user_id.toString() : null,
    full_name: this.full_name,
    email: this.email,
    phone: this.phone,
    date_of_birth: this.date_of_birth
      ? this.date_of_birth.toISOString().slice(0, 10)
      : null,
    gender: this.gender,
    blood_group: this.blood_group,
    address: this.address,
    allergies: this.allergies,
    medical_history: this.medical_history,
    is_active: Boolean(this.is_active),
    created_at: this.created_at,
    updated_at: this.updated_at,
  }
}

export const Patient = mongoose.model('Patient', patientSchema)

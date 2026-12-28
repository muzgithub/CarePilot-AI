import mongoose from 'mongoose'

const doctorPhotoSchema = new mongoose.Schema(
  {
    doctor_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true, unique: true },
    content_type: { type: String, required: true, enum: ['image/jpeg', 'image/png', 'image/webp'] },
    data: { type: Buffer, required: true },
  },
  { timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' } },
)

export const DoctorPhoto = mongoose.model('DoctorPhoto', doctorPhotoSchema)

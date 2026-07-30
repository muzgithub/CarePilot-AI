import mongoose from 'mongoose'
import bcrypt from 'bcryptjs'
import { ROLES } from '../config/env.js'

const userSchema = new mongoose.Schema(
  {
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    password_hash: {
      type: String,
      required: true,
      select: false,
    },
    full_name: {
      type: String,
      required: true,
      trim: true,
    },
    role: {
      type: String,
      enum: ROLES,
      default: 'patient',
      index: true,
    },
    is_active: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: { createdAt: 'created_at', updatedAt: 'updated_at' },
  },
)

userSchema.methods.comparePassword = async function comparePassword(password) {
  return bcrypt.compare(password, this.password_hash)
}

userSchema.statics.hashPassword = async function hashPassword(password) {
  return bcrypt.hash(password, 10)
}

userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    id: this._id.toString(),
    email: this.email,
    full_name: this.full_name,
    role: this.role,
  }
}

export const User = mongoose.model('User', userSchema)

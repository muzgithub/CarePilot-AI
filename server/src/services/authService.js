import crypto from 'crypto'
import { User } from '../models/User.js'
import { Patient } from '../models/Patient.js'
import { PasswordReset } from '../models/PasswordReset.js'
import { ROLES } from '../config/env.js'
import { signToken } from '../utils/jwt.js'

function validationError(errors) {
  const err = new Error('Validation failed')
  err.status = 422
  err.errors = errors
  return err
}

export async function attemptLogin(email, password) {
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password_hash')
  if (!user || !user.is_active) {
    return null
  }
  const ok = await user.comparePassword(password)
  if (!ok) {
    return null
  }
  return user
}

export async function createUser({ email, password, full_name, role }) {
  const normalizedRole = String(role || 'patient').toLowerCase().trim()
  const normalizedEmail = String(email || '').toLowerCase().trim()
  const fullName = String(full_name || '').trim()

  const errors = {}
  if (!ROLES.includes(normalizedRole)) {
    errors.role = 'Invalid role.'
  }
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    errors.email = 'Valid email is required.'
  }
  if (!password || String(password).length < 8) {
    errors.password = 'Password must be at least 8 characters.'
  }
  if (!fullName || fullName.length < 2) {
    errors.full_name = 'Full name is required.'
  }
  if (Object.keys(errors).length) {
    throw validationError(errors)
  }

  const exists = await User.findOne({ email: normalizedEmail })
  if (exists) {
    throw validationError({ email: 'An account with this email already exists.' })
  }

  const password_hash = await User.hashPassword(password)
  const user = await User.create({
    email: normalizedEmail,
    password_hash,
    full_name: fullName,
    role: normalizedRole,
    is_active: true,
  })

  return user
}

export async function registerPatient(input) {
  const fullName = String(input.full_name || '').trim()
  const email = String(input.email || '').toLowerCase().trim()
  const password = String(input.password || '')
  const phone = String(input.phone || '').trim()
  const dateOfBirth = String(input.date_of_birth || '').trim()
  const gender = String(input.gender || 'unspecified').toLowerCase().trim()

  const errors = {}
  if (!fullName || fullName.length < 2) errors.full_name = 'Full name is required.'
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Valid email is required.'
  if (password.length < 8) errors.password = 'Password must be at least 8 characters.'
  if (phone && !/^[0-9+\-\s]{7,20}$/.test(phone)) errors.phone = 'Invalid phone format.'
  if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
    errors.date_of_birth = 'Use YYYY-MM-DD format.'
  }
  if (!['male', 'female', 'other', 'unspecified'].includes(gender)) {
    errors.gender = 'Invalid gender.'
  }
  if (Object.keys(errors).length) {
    throw validationError(errors)
  }

  const patientEmailExists = await Patient.findOne({ email })
  if (patientEmailExists) {
    throw validationError({ email: 'A patient with this email already exists.' })
  }

  const user = await createUser({
    email,
    password,
    full_name: fullName,
    role: 'patient',
  })

  const patient_code = await Patient.nextPatientCode()
  const patient = await Patient.create({
    patient_code,
    user_id: user._id,
    full_name: fullName,
    email,
    phone: phone || null,
    date_of_birth: dateOfBirth ? new Date(dateOfBirth) : null,
    gender,
  })

  const token = signToken(user)
  return {
    token,
    token_type: 'Bearer',
    user: user.toPublicJSON(),
    patient: {
      id: patient._id.toString(),
      patient_code: patient.patient_code,
      full_name: patient.full_name,
      email: patient.email,
    },
  }
}

export async function createPasswordReset(email) {
  const user = await User.findOne({
    email: email.toLowerCase().trim(),
    is_active: true,
  })
  if (!user) {
    return null
  }

  const token = crypto.randomBytes(32).toString('hex')
  const token_hash = crypto.createHash('sha256').update(token).digest('hex')
  const expires_at = new Date(Date.now() + 60 * 60 * 1000)

  await PasswordReset.create({
    user_id: user._id,
    token_hash,
    expires_at,
  })

  return {
    email: user.email,
    full_name: user.full_name,
    token,
    expires_at: expires_at.toISOString(),
  }
}

export async function resetPassword(token, password) {
  if (!token || String(password).length < 8) {
    return false
  }

  const token_hash = crypto.createHash('sha256').update(token).digest('hex')
  const row = await PasswordReset.findOne({
    token_hash,
    used_at: null,
    expires_at: { $gt: new Date() },
  })

  if (!row) {
    return false
  }

  const password_hash = await User.hashPassword(password)
  await User.findByIdAndUpdate(row.user_id, { password_hash })
  row.used_at = new Date()
  await row.save()
  return true
}

export function issueAuthPayload(user) {
  return {
    token: signToken(user),
    token_type: 'Bearer',
    user: user.toPublicJSON(),
  }
}

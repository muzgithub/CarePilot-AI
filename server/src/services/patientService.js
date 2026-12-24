import mongoose from 'mongoose'
import { Assignment } from '../models/Assignment.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { Patient, BLOOD_GROUPS, GENDERS } from '../models/Patient.js'

function validationError(errors) {
  const err = new Error('Validation failed')
  err.status = 422
  err.errors = errors
  return err
}

function httpError(message, status) {
  const err = new Error(message)
  err.status = status
  return err
}

function isStaff(actor) {
  return ['admin', 'navigator', 'doctor'].includes(actor.role)
}

async function doctorAccessiblePatientIds(actorUserId) {
  const doctor = await Doctor.findOne({ user_id: actorUserId })
  if (!doctor) return []

  const doctorId = doctor._id
  const [assigned, appointed] = await Promise.all([
    Assignment.find({ doctor_id: doctorId, status: 'active' }).distinct('patient_id'),
    Appointment.find({ doctor_id: doctorId }).distinct('patient_id'),
  ])

  const set = new Set([...assigned, ...appointed].map((id) => id.toString()))
  return [...set].map((id) => new mongoose.Types.ObjectId(id))
}

export { doctorAccessiblePatientIds }

export async function doctorHasPatientAccess(actorUserId, patientId) {
  const ids = await doctorAccessiblePatientIds(actorUserId)
  return ids.some((id) => id.toString() === String(patientId))
}

export async function canAccessPatient(actor, patient) {
  if (['admin', 'navigator', 'medical'].includes(actor.role)) return true
  if (actor.role === 'patient') {
    return patient.user_id && String(patient.user_id) === String(actor._id || actor.id)
  }
  if (actor.role === 'doctor') {
    return doctorHasPatientAccess(actor._id || actor.id, patient._id || patient.id)
  }
  return false
}

function validatePatientInput(input, { creating }) {
  const errors = {}
  const fullName = String(input.full_name ?? '').trim()
  const email = String(input.email ?? '').toLowerCase().trim()
  const phone = String(input.phone ?? '').trim()
  const dob = String(input.date_of_birth ?? '').trim()
  const gender = String(input.gender ?? 'unspecified').toLowerCase().trim()
  const blood = String(input.blood_group ?? 'unknown').trim()
  const address = String(input.address ?? '').trim()
  const allergies = String(input.allergies ?? '').trim()
  const history = String(input.medical_history ?? '').trim()
  let userId = input.user_id ?? null
  const isActive = input.is_active === undefined ? true : Boolean(input.is_active)

  if (!fullName || fullName.length < 2) {
    errors.full_name = 'Full name is required (min 2 characters).'
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'A valid email is required.'
  }
  if (phone && !/^[0-9+\-\s]{7,20}$/.test(phone)) {
    errors.phone = 'Phone format is invalid.'
  }

  let dateOfBirth = null
  if (dob) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dob)) {
      errors.date_of_birth = 'Date of birth must be a valid past date (YYYY-MM-DD).'
    } else {
      const dt = new Date(`${dob}T00:00:00`)
      const today = new Date()
      today.setHours(23, 59, 59, 999)
      if (Number.isNaN(dt.getTime()) || dt > today) {
        errors.date_of_birth = 'Date of birth must be a valid past date (YYYY-MM-DD).'
      } else {
        dateOfBirth = dt
      }
    }
  }

  if (!GENDERS.includes(gender)) errors.gender = 'Invalid gender value.'
  if (!BLOOD_GROUPS.includes(blood)) errors.blood_group = 'Invalid blood group.'

  if (userId !== null && userId !== undefined && userId !== '') {
    if (!mongoose.isValidObjectId(userId)) {
      errors.user_id = 'Invalid linked user id.'
    }
  } else {
    userId = null
  }

  if (Object.keys(errors).length) {
    throw validationError(errors)
  }

  return {
    full_name: fullName,
    email,
    phone: phone || null,
    date_of_birth: dateOfBirth,
    gender,
    blood_group: blood,
    address: address || null,
    allergies: allergies || null,
    medical_history: history || null,
    user_id: userId,
    is_active: isActive,
    creating,
  }
}

async function assertUniqueEmail(email, ignoreId = null) {
  const query = { email }
  if (ignoreId) query._id = { $ne: ignoreId }
  const exists = await Patient.findOne(query)
  if (exists) {
    throw validationError({ email: 'Email already exists.' })
  }
}

async function scopeFilter(actor) {
  if (actor.role === 'patient') {
    return { user_id: actor._id }
  }
  if (actor.role === 'doctor') {
    const ids = await doctorAccessiblePatientIds(actor._id)
    return { _id: { $in: ids } }
  }
  return {}
}

export async function listPatients(actor, { search = '', page = 1, perPage = 10 } = {}) {
  page = Math.max(1, Number(page) || 1)
  perPage = Math.min(50, Math.max(5, Number(perPage) || 10))

  const filter = await scopeFilter(actor)
  const q = String(search || '').trim()
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    filter.$or = [
      { full_name: rx },
      { email: rx },
      { phone: rx },
      { patient_code: rx },
    ]
  }

  const [total, rows] = await Promise.all([
    Patient.countDocuments(filter),
    Patient.find(filter)
      .sort({ updated_at: -1, _id: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
  ])

  return {
    items: rows.map((r) => r.toPublicJSON()),
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
  }
}

export async function findPatient(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const patient = await Patient.findById(id)
  if (!patient) return null
  if (!(await canAccessPatient(actor, patient))) {
    throw httpError('Forbidden', 403)
  }
  return patient.toPublicJSON()
}

export async function createPatient(input, actor) {
  if (!isStaff(actor)) throw httpError('Forbidden', 403)
  const data = validatePatientInput(input, { creating: true })
  await assertUniqueEmail(data.email)

  const patient_code = await Patient.nextPatientCode()
  const patient = await Patient.create({
    patient_code,
    ...data,
  })
  return patient.toPublicJSON()
}

export async function updatePatient(id, input, actor) {
  const existing = await Patient.findById(id)
  if (!existing) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, existing))) throw httpError('Forbidden', 403)

  let merged = { ...input }
  if (actor.role === 'patient') {
    merged = {
      full_name: existing.full_name,
      email: existing.email,
      date_of_birth: existing.date_of_birth
        ? existing.date_of_birth.toISOString().slice(0, 10)
        : null,
      gender: existing.gender,
      blood_group: existing.blood_group,
      user_id: existing.user_id,
      is_active: existing.is_active,
      phone: input.phone ?? existing.phone,
      address: input.address ?? existing.address,
      allergies: input.allergies ?? existing.allergies,
      medical_history: input.medical_history ?? existing.medical_history,
    }
  } else if (!isStaff(actor)) {
    throw httpError('Forbidden', 403)
  } else {
    merged = {
      full_name: input.full_name ?? existing.full_name,
      email: input.email ?? existing.email,
      phone: input.phone ?? existing.phone,
      date_of_birth:
        input.date_of_birth !== undefined
          ? input.date_of_birth
          : existing.date_of_birth
            ? existing.date_of_birth.toISOString().slice(0, 10)
            : null,
      gender: input.gender ?? existing.gender,
      blood_group: input.blood_group ?? existing.blood_group,
      address: input.address ?? existing.address,
      allergies: input.allergies ?? existing.allergies,
      medical_history: input.medical_history ?? existing.medical_history,
      user_id: input.user_id !== undefined ? input.user_id : existing.user_id,
      is_active: input.is_active !== undefined ? input.is_active : existing.is_active,
    }
  }

  const data = validatePatientInput(merged, { creating: false })
  await assertUniqueEmail(data.email, existing._id)

  Object.assign(existing, data)
  await existing.save()
  return existing.toPublicJSON()
}

export async function deletePatient(id, actor) {
  if (!isStaff(actor)) throw httpError('Forbidden', 403)
  const existing = await Patient.findById(id)
  if (!existing) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, existing))) throw httpError('Forbidden', 403)
  await existing.deleteOne()
}

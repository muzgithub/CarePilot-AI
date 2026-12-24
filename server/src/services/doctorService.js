import mongoose from 'mongoose'
import { createUser } from './authService.js'
import { Doctor, WEEKDAYS, defaultWorkingHours } from '../models/Doctor.js'
import { User } from '../models/User.js'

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

function isAdminStaff(actor) {
  return ['admin', 'navigator'].includes(actor.role)
}

export function canAccessDoctor(actor, doctor) {
  if (['admin', 'navigator', 'patient'].includes(actor.role)) return true
  return actor.role === 'doctor' && String(doctor.user_id) === String(actor._id || actor.id)
}

function validateDoctorInput(input) {
  const errors = {}
  const fullName = String(input.full_name ?? '').trim()
  const email = String(input.email ?? '').toLowerCase().trim()
  const phone = String(input.phone ?? '').trim()
  const department = String(input.department ?? '').trim()
  const specialization = String(input.specialization ?? '').trim()
  const fee = input.consultation_fee ?? 0
  const bio = String(input.bio ?? '').trim()
  const isActive = input.is_active === undefined ? true : Boolean(input.is_active)

  if (!fullName || fullName.length < 2) errors.full_name = 'Full name is required.'
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Valid email is required.'
  }
  if (phone && !/^[0-9+\-\s]{7,20}$/.test(phone)) errors.phone = 'Invalid phone format.'
  if (!department) errors.department = 'Department is required.'
  if (!specialization) errors.specialization = 'Specialization is required.'
  if (Number.isNaN(Number(fee)) || Number(fee) < 0) {
    errors.consultation_fee = 'Consultation fee must be 0 or more.'
  }

  if (Object.keys(errors).length) throw validationError(errors)

  return {
    full_name: fullName,
    email,
    phone: phone || null,
    department,
    specialization,
    consultation_fee: Math.round(Number(fee) * 100) / 100,
    bio: bio || null,
    is_active: isActive,
  }
}

async function assertUniqueDoctorEmail(email, ignoreId = null) {
  const query = { email }
  if (ignoreId) query._id = { $ne: ignoreId }
  if (await Doctor.findOne(query)) {
    throw validationError({ email: 'Email already exists.' })
  }

  const userQuery = { email }
  if (ignoreId) {
    const linked = await Doctor.findById(ignoreId).select('user_id')
    if (linked?.user_id) {
      userQuery._id = { $ne: linked.user_id }
    }
  }
  if (await User.findOne(userQuery)) {
    throw validationError({ email: 'A login account with this email already exists.' })
  }
}

function normalizeWorkingHours(hoursInput) {
  if (!Array.isArray(hoursInput) || hoursInput.length === 0) {
    throw validationError({ working_hours: 'Working hours array is required.' })
  }

  const errors = {}
  const byDay = {}

  hoursInput.forEach((row, index) => {
    const day = String(row.day_of_week ?? '')
      .toLowerCase()
      .trim()
    const start = String(row.start_time ?? '').trim().slice(0, 5)
    const end = String(row.end_time ?? '').trim().slice(0, 5)
    const available = Boolean(row.is_available)

    if (!WEEKDAYS.includes(day)) {
      errors[`working_hours.${index}.day_of_week`] = 'Invalid day.'
      return
    }
    if (!/^\d{2}:\d{2}$/.test(start) || !/^\d{2}:\d{2}$/.test(end)) {
      errors[`working_hours.${index}.time`] = 'Use HH:MM format.'
      return
    }
    if (available && start >= end) {
      errors[`working_hours.${index}.time`] = 'Start time must be before end time.'
      return
    }

    byDay[day] = {
      day_of_week: day,
      start_time: start,
      end_time: end,
      is_available: available,
    }
  })

  if (Object.keys(errors).length) throw validationError(errors)

  return WEEKDAYS.map(
    (day) =>
      byDay[day] || {
        day_of_week: day,
        start_time: '09:00',
        end_time: '17:00',
        is_available: !['saturday', 'sunday'].includes(day),
      },
  )
}

export async function listDoctors(actor, { search = '', page = 1, perPage = 10 } = {}) {
  page = Math.max(1, Number(page) || 1)
  perPage = Math.min(50, Math.max(5, Number(perPage) || 10))

  const filter = {}
  if (actor.role === 'doctor') {
    filter.user_id = actor._id
  }

  const q = String(search || '').trim()
  if (q) {
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
    filter.$or = [
      { full_name: rx },
      { email: rx },
      { department: rx },
      { specialization: rx },
      { doctor_code: rx },
    ]
  }

  const [total, rows] = await Promise.all([
    Doctor.countDocuments(filter),
    Doctor.find(filter)
      .sort({ updated_at: -1, _id: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
  ])

  return {
    items: rows.map((r) => r.toPublicJSON({ withHours: false })),
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
  }
}

export async function findDoctor(id, actor, { withHours = true } = {}) {
  if (!mongoose.isValidObjectId(id)) return null
  const doctor = await Doctor.findById(id)
  if (!doctor) return null
  if (!canAccessDoctor(actor, doctor)) throw httpError('Forbidden', 403)
  return doctor.toPublicJSON({ withHours })
}

export async function createDoctor(input, actor) {
  if (!isAdminStaff(actor)) throw httpError('Forbidden', 403)

  const data = validateDoctorInput(input)
  const password = String(input.password ?? '')
  if (password.length < 8) {
    throw validationError({
      password: 'Login password is required (min 8 characters) so the doctor can sign in.',
    })
  }

  await assertUniqueDoctorEmail(data.email)

  const user = await createUser({
    email: data.email,
    password,
    full_name: data.full_name,
    role: 'doctor',
  })

  const doctor_code = await Doctor.nextDoctorCode()
  const doctor = await Doctor.create({
    doctor_code,
    user_id: user._id,
    ...data,
    working_hours: defaultWorkingHours(),
  })

  return doctor.toPublicJSON()
}

export async function updateDoctor(id, input, actor) {
  const existing = await Doctor.findById(id)
  if (!existing) throw httpError('Doctor not found', 404)
  if (!canAccessDoctor(actor, existing)) throw httpError('Forbidden', 403)

  let merged
  if (actor.role === 'doctor') {
    if (String(existing.user_id) !== String(actor._id)) throw httpError('Forbidden', 403)
    merged = {
      full_name: existing.full_name,
      email: existing.email,
      department: existing.department,
      consultation_fee: existing.consultation_fee,
      is_active: existing.is_active,
      phone: input.phone ?? existing.phone,
      bio: input.bio ?? existing.bio,
      specialization: input.specialization ?? existing.specialization,
    }
  } else if (!isAdminStaff(actor)) {
    throw httpError('Forbidden', 403)
  } else {
    merged = {
      full_name: input.full_name ?? existing.full_name,
      email: input.email ?? existing.email,
      phone: input.phone ?? existing.phone,
      department: input.department ?? existing.department,
      specialization: input.specialization ?? existing.specialization,
      consultation_fee:
        input.consultation_fee !== undefined ? input.consultation_fee : existing.consultation_fee,
      bio: input.bio ?? existing.bio,
      is_active: input.is_active !== undefined ? input.is_active : existing.is_active,
    }
  }

  const data = validateDoctorInput(merged)
  await assertUniqueDoctorEmail(data.email, existing._id)

  Object.assign(existing, data)
  await existing.save()

  if (existing.user_id && (data.full_name || data.email)) {
    await User.findByIdAndUpdate(existing.user_id, {
      full_name: data.full_name,
      email: data.email,
    })
  }

  return existing.toPublicJSON()
}

export async function deleteDoctor(id, actor) {
  if (!isAdminStaff(actor)) throw httpError('Forbidden', 403)
  const existing = await Doctor.findById(id)
  if (!existing) throw httpError('Doctor not found', 404)
  await existing.deleteOne()
}

export async function updateWorkingHours(id, hoursInput, actor) {
  const doctor = await Doctor.findById(id)
  if (!doctor) throw httpError('Doctor not found', 404)
  if (!canAccessDoctor(actor, doctor)) throw httpError('Forbidden', 403)

  if (actor.role === 'doctor' && String(doctor.user_id) !== String(actor._id)) {
    throw httpError('Forbidden', 403)
  }
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }

  doctor.working_hours = normalizeWorkingHours(hoursInput)
  await doctor.save()
  return doctor.toPublicJSON()
}

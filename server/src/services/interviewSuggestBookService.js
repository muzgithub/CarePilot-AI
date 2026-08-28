import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Doctor } from '../models/Doctor.js'
import { Patient } from '../models/Patient.js'
import { assignDoctor } from './assignmentService.js'
import { bookAppointment, getSlots } from './appointmentService.js'
import { findDoctorsForDepartment } from './doctorMatchService.js'
import { findHealthInterview } from './healthInterviewService.js'
import { ensureGeminiRecommendation } from './specialistRecommendationService.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function ymd(d) {
  const x = new Date(d)
  const m = String(x.getMonth() + 1).padStart(2, '0')
  const day = String(x.getDate()).padStart(2, '0')
  return `${x.getFullYear()}-${m}-${day}`
}

function addDays(base, n) {
  const d = new Date(base)
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() + n)
  return d
}

async function assertCanUseInterview(interviewId, actor) {
  const interview = await findHealthInterview(interviewId, actor)
  if (!interview) throw httpError('Health interview not found', 404)

  if (actor.role === 'patient') {
    const mine = await Patient.findOne({ user_id: actor._id })
    if (!mine || String(mine._id) !== String(interview.patient_id)) {
      throw httpError('Forbidden', 403)
    }
  } else if (!['admin', 'navigator', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }

  return interview
}

/** Scan upcoming calendar days for the next open slots for one doctor. */
export async function findUpcomingSlots(actor, doctorId, { days = 10, limit = 6 } = {}) {
  const out = []
  const start = addDays(new Date(), 0)
  for (let i = 0; i < days && out.length < limit; i += 1) {
    const date = ymd(addDays(start, i))
    try {
      const day = await getSlots(actor, doctorId, date)
      for (const slot of day.slots || []) {
        if (!slot.available) continue
        out.push({
          date,
          start: slot.start,
          end: slot.end,
          label: slot.label,
          day_label: new Date(`${date}T12:00:00`).toLocaleDateString('en-IN', {
            weekday: 'short',
            day: 'numeric',
            month: 'short',
          }),
        })
        if (out.length >= limit) break
      }
    } catch {
      // skip invalid/past days
    }
  }
  return out
}

/**
 * After interview submit: department suggestion + ranked doctors with availability.
 * Safe for the owning patient (and staff with access).
 */
export async function suggestDoctorsWithAvailability(interviewId, actor, query = {}) {
  const interview = await assertCanUseInterview(interviewId, actor)
  const recommendation = await ensureGeminiRecommendation(interviewId, actor)
  const department = recommendation?.department || null
  const matched = await findDoctorsForDepartment(department, {
    limit: Math.min(8, Number(query.limit) || 6),
  })
  const days = Math.min(14, Math.max(3, Number(query.days) || 10))
  const top = matched.doctors

  const suggested_doctors = []
  for (const d of top) {
    const next_slots = await findUpcomingSlots(actor, d._id.toString(), { days, limit: 5 })
    suggested_doctors.push({
      ...d.toPublicJSON({ withHours: false }),
      next_slot: next_slots[0] || null,
      next_slots,
      has_availability: next_slots.length > 0,
    })
  }

  // Prefer doctors who have an open slot soon (still within the same department)
  suggested_doctors.sort((a, b) => {
    if (a.has_availability !== b.has_availability) return a.has_availability ? -1 : 1
    if (a.next_slot && b.next_slot) {
      return String(a.next_slot.start).localeCompare(String(b.next_slot.start))
    }
    return String(a.full_name || '').localeCompare(String(b.full_name || ''))
  })

  return {
    interview_id: String(interview.id || interviewId),
    patient_id: interview.patient_id,
    patient_name: interview.patient_name,
    patient_code: interview.patient_code,
    recommendation,
    suggested_department: department,
    match_mode: matched.match_mode,
    empty_reason: matched.empty_reason,
    suggested_doctors,
    disclaimer: DISCLAIMER,
  }
}

/**
 * Patient (or staff) books a suggested doctor.
 * mode=auto → first upcoming slot for doctor
 * mode=manual → scheduled_at required
 * Also creates/updates active assignment for continuity.
 */
export async function bookSuggestedDoctor(interviewId, actor, input = {}) {
  const interview = await assertCanUseInterview(interviewId, actor)
  const doctorId = String(input.doctor_id || '').trim()
  const mode = String(input.mode || 'auto').toLowerCase() === 'manual' ? 'manual' : 'auto'

  if (!doctorId || !mongoose.isValidObjectId(doctorId)) {
    throw httpError('Validation failed', 422, { doctor_id: 'Select a doctor.' })
  }

  const doctor = await Doctor.findById(doctorId)
  if (!doctor || !doctor.is_active || !doctor.user_id) {
    throw httpError('Doctor not found or unavailable for booking', 404)
  }

  let scheduledAt = null
  if (mode === 'manual') {
    scheduledAt = String(input.scheduled_at || '').trim()
    if (!scheduledAt) {
      throw httpError('Validation failed', 422, {
        scheduled_at: 'Pick a date and time slot.',
      })
    }
  } else {
    const upcoming = await findUpcomingSlots(actor, doctorId, { days: 14, limit: 1 })
    if (!upcoming.length) {
      throw httpError('No open slots in the next 2 weeks for this doctor. Try Manual book.', 409)
    }
    scheduledAt = upcoming[0].start
  }

  const recommendation = await ensureGeminiRecommendation(interviewId, actor)
  const department = recommendation?.department || doctor.department

  // Assignment for care continuity (patient may self-assign when booking own interview)
  let assignment = null
  try {
    assignment = await assignDoctor(
      {
        patient_id: interview.patient_id,
        doctor_id: doctorId,
        health_interview_id: interviewId,
        recommended_department: department,
        notes: `Patient booked from interview suggestions (${mode})`,
      },
      actor,
      { allowPatientSelf: true },
    )
  } catch (err) {
    // Booking can still proceed if assignment fails for staff edge cases
    if (err.status && err.status !== 403) {
      // continue — bookAppointment is the critical path
    }
  }

  const appointment = await bookAppointment(
    {
      patient_id: interview.patient_id,
      doctor_id: doctorId,
      scheduled_at: scheduledAt,
      health_interview_id: interviewId,
      notes: `Booked from symptom interview suggestions (${mode}) · interview ${interviewId}`,
    },
    actor,
  )

  return {
    mode,
    assignment,
    appointment,
    doctor: doctor.toPublicJSON({ withHours: false }),
    recommendation,
    disclaimer: DISCLAIMER,
  }
}

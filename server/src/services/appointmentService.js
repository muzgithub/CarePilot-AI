import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { Patient } from '../models/Patient.js'
import { canAccessPatient } from './patientService.js'
import { generateJsonWithMeta, isLlmConfigured } from '../utils/gemini.js'
import { applyDoctorIdScope, applyPatientIdScope } from '../utils/scopeFilters.js'
import { buildTimeSlots, slotKeyFromDate } from '../utils/slotBuilder.js'
import { paymentStatusMap } from './paymentStatusService.js'
import { deliverToUser } from './notificationService.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function pad(n) {
  return String(n).padStart(2, '0')
}

export function formatDateTime(date) {
  const d = new Date(date)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`
}

export function formatDateOnly(date) {
  if (!date) return null
  const d = new Date(date)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

function weekdayName(date) {
  return new Date(date).toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
}

export async function mapAppointment(row, patient = null, doctor = null) {
  if (!patient) patient = await Patient.findById(row.patient_id)
  if (!doctor) doctor = await Doctor.findById(row.doctor_id)
  return {
    id: row._id.toString(),
    appointment_number: row.appointment_number,
    patient_id: row.patient_id.toString(),
    doctor_id: row.doctor_id.toString(),
    patient_name: patient?.full_name || null,
    patient_code: patient?.patient_code || null,
    patient_user_id: patient?.user_id ? patient.user_id.toString() : null,
    doctor_name: doctor?.full_name || null,
    doctor_code: doctor?.doctor_code || null,
    doctor_user_id: doctor?.user_id ? doctor.user_id.toString() : null,
    department: doctor?.department || null,
    scheduled_at: formatDateTime(row.scheduled_at),
    status: row.status,
    fee: Number(row.fee || 0),
    notes: row.notes,
    completed_at: row.completed_at ? formatDateTime(row.completed_at) : null,
    discussion_raw: row.discussion_raw,
    discussion_summary: row.discussion_summary,
    summary_source: row.summary_source,
    summary_generated_at: row.summary_generated_at
      ? formatDateTime(row.summary_generated_at)
      : null,
    suggested_revisit_on: formatDateOnly(row.suggested_revisit_on),
    revisit_notes: row.revisit_notes,
    booked_by_user_id: row.booked_by_user_id ? row.booked_by_user_id.toString() : null,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

async function assertCanAccessAppointment(actor, row, patient, doctor) {
  if (['admin', 'navigator'].includes(actor.role)) return true
  if (actor.role === 'patient') {
    return patient?.user_id && String(patient.user_id) === String(actor._id)
  }
  if (actor.role === 'doctor') {
    return doctor?.user_id && String(doctor.user_id) === String(actor._id)
  }
  return false
}

function parseScheduledAt(value) {
  const raw = String(value || '').trim()
  // Accept "YYYY-MM-DD HH:mm:ss" or ISO
  const normalized = raw.includes('T') ? raw : raw.replace(' ', 'T')
  const d = new Date(normalized)
  if (Number.isNaN(d.getTime())) return null
  return d
}

export async function getSlots(actor, doctorId, date) {
  if (!mongoose.isValidObjectId(doctorId)) throw httpError('Doctor is required', 422)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) {
    throw httpError('Validation failed', 422, { date: 'Use YYYY-MM-DD format.' })
  }

  const doctor = await Doctor.findById(doctorId)
  if (!doctor || !doctor.is_active) throw httpError('Doctor not found', 404)

  const day = new Date(`${date}T00:00:00`)
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  if (day < today) {
    throw httpError('Validation failed', 422, { date: 'Date must be today or later.' })
  }

  const weekday = weekdayName(day)
  const hours = (doctor.working_hours || []).find((h) => h.day_of_week === weekday)
  if (!hours || !hours.is_available) {
    return {
      doctor: doctor.toPublicJSON({ withHours: false }),
      slots: [],
      message: `Doctor not available on ${date}`,
    }
  }

  const start = String(hours.start_time).slice(0, 5)
  const end = String(hours.end_time).slice(0, 5)
  const now = new Date()

  const booked = await Appointment.find({
    doctor_id: doctorId,
    status: 'scheduled',
    scheduled_at: {
      $gte: new Date(`${date}T00:00:00`),
      $lte: new Date(`${date}T23:59:59`),
    },
  }).select('scheduled_at')

  const bookedKeys = new Set(
    booked.map((b) => {
      const d = new Date(b.scheduled_at)
      return slotKeyFromDate(date, d)
    }),
  )

  const slots = buildTimeSlots({ date, startTime: start, endTime: end, now, bookedKeys })

  return {
    doctor: doctor.toPublicJSON({ withHours: false }),
    slots,
  }
}

export async function listAppointments(actor, query = {}) {
  const page = Math.max(1, Number(query.page) || 1)
  const perPage = Math.min(50, Math.max(5, Number(query.per_page || query.perPage) || 10))
  const filter = {}

  if (actor.role === 'patient') {
    await applyPatientIdScope(actor, filter, query.patient_id)
  } else if (actor.role === 'doctor') {
    const { empty } = await applyDoctorIdScope(actor, filter, query.doctor_id)
    if (empty) {
      return {
        items: [],
        pagination: { page, per_page: perPage, total: 0, total_pages: 1 },
      }
    }
    await applyPatientIdScope(actor, filter, query.patient_id)
  } else {
    await applyPatientIdScope(actor, filter, query.patient_id)
    await applyDoctorIdScope(actor, filter, query.doctor_id)
  }

  if (query.status) filter.status = query.status
  if (query.date && /^\d{4}-\d{2}-\d{2}$/.test(query.date)) {
    filter.scheduled_at = {
      $gte: new Date(`${query.date}T00:00:00`),
      $lte: new Date(`${query.date}T23:59:59`),
    }
  }

  const [total, rows] = await Promise.all([
    Appointment.countDocuments(filter),
    Appointment.find(filter)
      .sort({ scheduled_at: -1, _id: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
  ])

  const patientIds = [...new Set(rows.map((r) => r.patient_id.toString()))]
  const doctorIds = [...new Set(rows.map((r) => r.doctor_id.toString()))]
  const [patients, doctors] = await Promise.all([
    Patient.find({ _id: { $in: patientIds } }),
    Doctor.find({ _id: { $in: doctorIds } }),
  ])
  const pMap = Object.fromEntries(patients.map((p) => [p._id.toString(), p]))
  const dMap = Object.fromEntries(doctors.map((d) => [d._id.toString(), d]))

  const items = []
  for (const row of rows) {
    items.push(
      await mapAppointment(row, pMap[row.patient_id.toString()], dMap[row.doctor_id.toString()]),
    )
  }

  const payMap = await paymentStatusMap({ appointmentIds: rows.map((r) => r._id.toString()) })
  for (const item of items) {
    const ps = payMap.by_appointment[item.id]
    item.fee_payment_status = ps?.status || (item.status === 'completed' && item.fee > 0 ? 'pending' : null)
    item.fee_payment_number = ps?.payment_number || null
    item.fee_paid = ps?.status === 'paid'
  }

  return {
    items,
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
  }
}

export async function findAppointment(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await Appointment.findById(id)
  if (!row) return null
  const patient = await Patient.findById(row.patient_id)
  const doctor = await Doctor.findById(row.doctor_id)
  if (!(await assertCanAccessAppointment(actor, row, patient, doctor))) {
    throw httpError('Forbidden', 403)
  }
  return mapAppointment(row, patient, doctor)
}

export async function bookAppointment(input, actor) {
  const patientId = String(input.patient_id || '').trim()
  const doctorId = String(input.doctor_id || '').trim()
  const scheduledAt = parseScheduledAt(input.scheduled_at)
  const notes = String(input.notes || '').trim()

  const errors = {}
  if (!patientId || !mongoose.isValidObjectId(patientId)) errors.patient_id = 'Patient is required.'
  if (!doctorId || !mongoose.isValidObjectId(doctorId)) errors.doctor_id = 'Doctor is required.'
  if (!scheduledAt) errors.scheduled_at = 'A valid scheduled time is required.'
  if (Object.keys(errors).length) throw httpError('Validation failed', 422, errors)

  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)
  if (actor.role === 'patient' && String(patient.user_id) !== String(actor._id)) {
    throw httpError('Forbidden', 403)
  }

  const doctor = await Doctor.findById(doctorId)
  if (!doctor || !doctor.is_active) throw httpError('Doctor not found or inactive', 404)

  const date = formatDateOnly(scheduledAt)
  const slotsData = await getSlots(actor, doctorId, date)
  const key = formatDateTime(scheduledAt).slice(0, 16)
  const match = (slotsData.slots || []).find((s) => s.start.slice(0, 16) === key && s.available)
  if (!match) throw httpError('Selected slot is not available', 409)

  const conflict = await Appointment.findOne({
    doctor_id: doctorId,
    status: 'scheduled',
    scheduled_at: scheduledAt,
  })
  if (conflict) throw httpError('Selected slot was just booked', 409)

  const appointment_number = await Appointment.nextAppointmentNumber(scheduledAt)
  const interviewId = String(input.health_interview_id || '').trim()
  const row = await Appointment.create({
    appointment_number,
    patient_id: patientId,
    doctor_id: doctorId,
    booked_by_user_id: actor._id,
    health_interview_id:
      interviewId && mongoose.isValidObjectId(interviewId) ? interviewId : null,
    scheduled_at: scheduledAt,
    status: 'scheduled',
    fee: doctor.consultation_fee || 0,
    notes: notes || null,
  })

  const mapped = await mapAppointment(row, patient, doctor)
  try {
    const when = mapped.scheduled_at
    if (patient.user_id) {
      await deliverToUser({
        user_id: patient.user_id,
        channel: 'in_app',
        title: 'Visit booked',
        body: `Your visit ${appointment_number} with ${doctor.full_name} is scheduled for ${when}.`,
        priority: 'normal',
        also_email: true,
        cta_url: '/app/appointments',
        cta_label: 'View visits',
      })
    }
    if (doctor.user_id) {
      await deliverToUser({
        user_id: doctor.user_id,
        channel: 'in_app',
        title: 'New visit booked',
        body: `${patient.full_name} booked ${appointment_number} on ${when}.`,
        priority: 'normal',
        also_email: true,
        cta_url: '/app/doctor-dashboard',
        cta_label: 'Open desk',
      })
    }
  } catch {
    // never fail booking for notify errors
  }

  return mapped
}

async function rewriteDiscussion(raw) {
  const text = String(raw || '').trim()
  if (!text) {
    return { summary: null, source: 'none' }
  }

  if (isLlmConfigured()) {
    const meta = await generateJsonWithMeta(
      `Rewrite these clinician visit notes into a short clinical discussion summary. Never diagnose a new disease. Return JSON {"summary":"..."}.\n\nNotes:\n${text}`,
    )
    if (meta.data?.summary) {
      return { summary: String(meta.data.summary).trim(), source: meta.provider || 'gemini' }
    }
  }

  const clipped = text.length > 400 ? `${text.slice(0, 397)}…` : text
  return {
    summary: `Visit discussion summary (rules): ${clipped}`,
    source: 'rules',
  }
}

async function loadOwnedAppointment(id, actor) {
  const row = await Appointment.findById(id)
  if (!row) throw httpError('Appointment not found', 404)
  const patient = await Patient.findById(row.patient_id)
  const doctor = await Doctor.findById(row.doctor_id)
  if (!(await assertCanAccessAppointment(actor, row, patient, doctor))) {
    throw httpError('Forbidden', 403)
  }
  if (actor.role === 'doctor' && String(doctor.user_id) !== String(actor._id)) {
    throw httpError('Forbidden', 403)
  }
  return { row, patient, doctor }
}

export async function cancelAppointment(id, actor) {
  const { row, patient, doctor } = await loadOwnedAppointment(id, actor)
  if (row.status !== 'scheduled') {
    throw httpError('Only scheduled appointments can be cancelled', 422)
  }
  row.status = 'cancelled'
  await row.save()
  return mapAppointment(row, patient, doctor)
}

export async function rescheduleAppointment(id, actor, input = {}) {
  const { row, patient, doctor } = await loadOwnedAppointment(id, actor)
  if (row.status !== 'scheduled') {
    throw httpError('Only scheduled appointments can be rescheduled', 422)
  }

  const scheduledAt = parseScheduledAt(input.scheduled_at)
  if (!scheduledAt) {
    throw httpError('Validation failed', 422, { scheduled_at: 'A valid scheduled time is required.' })
  }

  const doctorId = row.doctor_id.toString()
  const date = formatDateOnly(scheduledAt)
  const slotsData = await getSlots(actor, doctorId, date)
  const key = formatDateTime(scheduledAt).slice(0, 16)
  const match = (slotsData.slots || []).find((s) => s.start.slice(0, 16) === key && s.available)
  if (!match) throw httpError('Selected slot is not available', 409)

  const conflict = await Appointment.findOne({
    _id: { $ne: row._id },
    doctor_id: doctorId,
    status: 'scheduled',
    scheduled_at: scheduledAt,
  })
  if (conflict) throw httpError('Selected slot was just booked', 409)

  const previous = formatDateTime(row.scheduled_at)
  row.scheduled_at = scheduledAt
  if (input.notes !== undefined) {
    row.notes = String(input.notes || '').trim() || row.notes
  }
  await row.save()

  const mapped = await mapAppointment(row, patient, doctor)
  try {
    const when = mapped.scheduled_at
    if (patient.user_id) {
      await deliverToUser({
        user_id: patient.user_id,
        channel: 'in_app',
        title: 'Visit rescheduled',
        body: `Visit ${mapped.appointment_number} moved from ${previous} to ${when}.`,
        priority: 'normal',
        also_email: true,
        cta_url: '/app/appointments',
        cta_label: 'View visits',
      })
    }
    if (doctor.user_id) {
      await deliverToUser({
        user_id: doctor.user_id,
        channel: 'in_app',
        title: 'Visit rescheduled',
        body: `${patient.full_name}: ${mapped.appointment_number} moved to ${when}.`,
        priority: 'normal',
        also_email: true,
        cta_url: '/app/doctor-dashboard',
        cta_label: 'Open desk',
      })
    }
  } catch {
    /* notify best-effort */
  }
  return mapped
}

export async function markNoShow(id, actor) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const { row, patient, doctor } = await loadOwnedAppointment(id, actor)
  if (row.status !== 'scheduled') {
    throw httpError('Only scheduled appointments can be marked no-show', 422)
  }
  row.status = 'no_show'
  await row.save()
  return mapAppointment(row, patient, doctor)
}

export async function completeAppointment(id, actor, input = {}) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const { row, patient, doctor } = await loadOwnedAppointment(id, actor)
  if (row.status !== 'scheduled') {
    throw httpError('Only scheduled appointments can be completed', 422)
  }

  const discussionRaw =
    input.discussion_raw !== undefined ? String(input.discussion_raw || '').trim() : row.discussion_raw
  let discussionSummary =
    input.discussion_summary !== undefined
      ? String(input.discussion_summary || '').trim()
      : row.discussion_summary
  let summarySource = row.summary_source || 'none'

  if (input.rewrite_with_ai && discussionRaw) {
    const rewritten = await rewriteDiscussion(discussionRaw)
    discussionSummary = rewritten.summary
    summarySource = rewritten.source
    row.summary_generated_at = new Date()
  } else if (discussionSummary && summarySource === 'none') {
    summarySource = 'manual'
  }

  row.discussion_raw = discussionRaw || null
  row.discussion_summary = discussionSummary || null
  row.summary_source = summarySource
  row.status = 'completed'
  row.completed_at = new Date()

  if (input.suggested_revisit_on) {
    const d = String(input.suggested_revisit_on)
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      row.suggested_revisit_on = new Date(`${d}T00:00:00`)
    }
  }
  if (input.revisit_notes !== undefined) {
    row.revisit_notes = String(input.revisit_notes || '').trim() || null
  }

  // Refresh consultation fee from doctor at complete time (bill uses this amount).
  if (doctor && doctor.consultation_fee != null) {
    row.fee = Math.max(0, Number(doctor.consultation_fee) || 0)
  }

  await row.save()
  const mapped = await mapAppointment(row, patient, doctor)
  try {
    const { ensurePendingForAppointment } = await import('./paymentService.js')
    await ensurePendingForAppointment(row._id.toString(), actor)
  } catch {
    // payments must not break visit completion
  }
  try {
    if (mapped.suggested_revisit_on) {
      const { ensureRevisitFromAppointment } = await import('./followUpService.js')
      await ensureRevisitFromAppointment(mapped, actor)
    }
  } catch {
    // follow-ups must not break visit completion
  }
  return mapped
}

export async function saveVisitNotes(id, actor, input = {}) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const { row, patient, doctor } = await loadOwnedAppointment(id, actor)
  if (row.status !== 'completed') {
    throw httpError('Visit notes can only be saved after completion', 422)
  }

  const discussionRaw =
    input.discussion_raw !== undefined ? String(input.discussion_raw || '').trim() : row.discussion_raw
  let discussionSummary =
    input.discussion_summary !== undefined
      ? String(input.discussion_summary || '').trim()
      : row.discussion_summary
  let summarySource = row.summary_source || 'none'

  if (input.rewrite_with_ai && discussionRaw) {
    const rewritten = await rewriteDiscussion(discussionRaw)
    discussionSummary = rewritten.summary
    summarySource = rewritten.source
    row.summary_generated_at = new Date()
  }

  row.discussion_raw = discussionRaw || null
  row.discussion_summary = discussionSummary || null
  row.summary_source = summarySource
  if (input.suggested_revisit_on) {
    const d = String(input.suggested_revisit_on)
    if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
      row.suggested_revisit_on = new Date(`${d}T00:00:00`)
    }
  }
  if (input.revisit_notes !== undefined) {
    row.revisit_notes = String(input.revisit_notes || '').trim() || null
  }
  await row.save()
  return mapAppointment(row, patient, doctor)
}

export async function rewriteAppointmentDiscussion(id, actor, input = {}) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const { row, patient, doctor } = await loadOwnedAppointment(id, actor)
  const raw =
    input.discussion_raw !== undefined
      ? String(input.discussion_raw || '').trim()
      : String(row.discussion_raw || '').trim()
  const rewritten = await rewriteDiscussion(raw)
  const persist = Boolean(input.save || input.persist)

  if (persist) {
    if (row.status === 'scheduled') {
      throw httpError('Cannot persist rewrite while appointment is still scheduled', 422)
    }
    row.discussion_raw = raw || null
    row.discussion_summary = rewritten.summary
    row.summary_source = rewritten.source
    row.summary_generated_at = new Date()
    await row.save()
  }

  const appointment = await mapAppointment(row, patient, doctor)
  return {
    appointment,
    discussion_raw: raw,
    discussion_summary: rewritten.summary,
    summary_source: rewritten.source,
    saved: persist,
    disclaimer: DISCLAIMER,
  }
}

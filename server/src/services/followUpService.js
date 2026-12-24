import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { FollowUp } from '../models/FollowUp.js'
import { Patient } from '../models/Patient.js'
import { Prescription } from '../models/Prescription.js'
import { canAccessPatient } from './patientService.js'
import { findPrescription } from './prescriptionService.js'
import { formatDateTime } from './appointmentService.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function assertCanWrite(actor) {
  if (!['admin', 'navigator', 'doctor', 'patient'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
}

function mapReminder(row, patient = null, appointment = null, prescription = null) {
  const due = new Date(row.due_at)
  const now = new Date()
  return {
    id: row._id.toString(),
    reminder_number: row.reminder_number,
    patient_id: row.patient_id.toString(),
    patient_name: patient?.full_name || null,
    patient_code: patient?.patient_code || null,
    patient_user_id: patient?.user_id ? patient.user_id.toString() : null,
    type: row.type,
    title: row.title,
    message: row.message,
    due_at: formatDateTime(row.due_at),
    status: row.status,
    prescription_id: row.prescription_id ? row.prescription_id.toString() : null,
    prescription_number: prescription?.prescription_number || null,
    appointment_id: row.appointment_id ? row.appointment_id.toString() : null,
    appointment_number: appointment?.appointment_number || null,
    medicine_name: row.medicine_name,
    dosage: row.dosage,
    frequency: row.frequency,
    created_by_user_id: row.created_by_user_id ? row.created_by_user_id.toString() : null,
    completed_at: row.completed_at ? formatDateTime(row.completed_at) : null,
    is_due: row.status === 'scheduled' && due.getTime() <= now.getTime(),
    is_upcoming: row.status === 'scheduled' && due.getTime() > now.getTime(),
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

async function mapReminders(rows) {
  const patientIds = [...new Set(rows.map((row) => row.patient_id?.toString()).filter(Boolean))]
  const appointmentIds = [...new Set(rows.map((row) => row.appointment_id?.toString()).filter(Boolean))]
  const prescriptionIds = [...new Set(rows.map((row) => row.prescription_id?.toString()).filter(Boolean))]
  const [patients, appointments, prescriptions] = await Promise.all([
    patientIds.length ? Patient.find({ _id: { $in: patientIds } }).lean() : [],
    appointmentIds.length ? Appointment.find({ _id: { $in: appointmentIds } }).lean() : [],
    prescriptionIds.length ? Prescription.find({ _id: { $in: prescriptionIds } }).lean() : [],
  ])
  const patientMap = new Map(patients.map((p) => [p._id.toString(), p]))
  const appointmentMap = new Map(appointments.map((a) => [a._id.toString(), a]))
  const prescriptionMap = new Map(prescriptions.map((rx) => [rx._id.toString(), rx]))
  return rows.map((row) =>
    mapReminder(
      row,
      patientMap.get(row.patient_id?.toString()) || null,
      row.appointment_id ? appointmentMap.get(row.appointment_id.toString()) || null : null,
      row.prescription_id ? prescriptionMap.get(row.prescription_id.toString()) || null : null,
    ),
  )
}

async function mapReminderDoc(row) {
  const [mapped] = await mapReminders([row])
  return mapped
}

function canAccess(actor, reminder) {
  if (['admin', 'navigator', 'doctor'].includes(actor.role)) return true
  if (actor.role === 'patient') {
    return reminder.patient_user_id && String(reminder.patient_user_id) === String(actor._id)
  }
  return false
}

async function buildScopeFilter(actor, filters = {}) {
  const filter = {}
  if (actor.role === 'patient') {
    const mine = await Patient.find({ user_id: actor._id }).select('_id')
    filter.patient_id = { $in: mine.map((p) => p._id) }
  } else if (filters.patient_id && mongoose.isValidObjectId(filters.patient_id)) {
    filter.patient_id = filters.patient_id
  }
  if (filters.type) filter.type = filters.type
  if (filters.status) filter.status = filters.status
  if (filters.due_before) filter.due_at = { ...(filter.due_at || {}), $lte: new Date(filters.due_before) }
  return filter
}

export async function listFollowUps(actor, query = {}) {
  const page = Math.max(1, Number(query.page) || 1)
  const perPage = Math.min(50, Math.max(5, Number(query.per_page || query.perPage) || 10))
  const filter = await buildScopeFilter(actor, query)
  const [total, rows] = await Promise.all([
    FollowUp.countDocuments(filter),
    FollowUp.find(filter)
      .sort({ due_at: 1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
  ])
  const items = await mapReminders(rows)
  items.sort((a, b) => {
    const rank = { scheduled: 0, completed: 1, cancelled: 2 }
    return (rank[a.status] ?? 9) - (rank[b.status] ?? 9)
  })
  return {
    items,
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
    disclaimer: DISCLAIMER,
  }
}

export async function upcomingFollowUps(actor, hours = 48) {
  const h = Math.min(168, Math.max(1, Number(hours) || 48))
  const dueBefore = new Date(Date.now() + h * 3600 * 1000)
  const filter = await buildScopeFilter(actor, { status: 'scheduled', due_before: dueBefore })
  const rows = await FollowUp.find(filter).sort({ due_at: 1 }).limit(50)
  const items = await mapReminders(rows)
  return {
    hours: h,
    items,
    due_now_count: items.filter((r) => r.is_due).length,
    disclaimer: DISCLAIMER,
  }
}

export async function findFollowUp(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await FollowUp.findById(id)
  if (!row) return null
  const reminder = await mapReminderDoc(row)
  if (!canAccess(actor, reminder)) throw httpError('Forbidden', 403)
  reminder.disclaimer = DISCLAIMER
  return reminder
}

async function validateCreate(input, actor) {
  const errors = {}
  const type = String(input.type || '').toLowerCase().trim()
  const title = String(input.title || '').trim()
  const message = String(input.message || '').trim() || null
  const dueRaw = String(input.due_at || '').trim()
  let patientId = String(input.patient_id || '').trim()

  if (!['medicine', 'appointment', 'revisit'].includes(type)) {
    errors.type = 'Type must be medicine, appointment, or revisit.'
  }
  if (!title) errors.title = 'Title is required.'
  if (!dueRaw) errors.due_at = 'Due date/time is required.'

  let dueAt = null
  if (dueRaw) {
    dueAt = new Date(dueRaw.replace(' ', 'T'))
    if (Number.isNaN(dueAt.getTime())) errors.due_at = 'Invalid due date/time.'
  }

  if (actor.role === 'patient') {
    const mine = await Patient.findOne({ user_id: actor._id })
    if (!mine) throw httpError('No patient profile linked', 404)
    patientId = mine._id.toString()
  } else if (!mongoose.isValidObjectId(patientId)) {
    errors.patient_id = 'Patient is required.'
  } else {
    const patient = await Patient.findById(patientId)
    if (!patient) errors.patient_id = 'Patient not found.'
    else if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)
  }

  if (Object.keys(errors).length) throw httpError('Validation failed', 422, errors)

  return {
    patient_id: patientId,
    type,
    title,
    message,
    due_at: dueAt,
    prescription_id:
      input.prescription_id && mongoose.isValidObjectId(input.prescription_id)
        ? input.prescription_id
        : null,
    appointment_id:
      input.appointment_id && mongoose.isValidObjectId(input.appointment_id)
        ? input.appointment_id
        : null,
    medicine_name: String(input.medicine_name || '').trim() || null,
    dosage: String(input.dosage || '').trim() || null,
    frequency: String(input.frequency || '').trim() || null,
  }
}

export async function createFollowUp(input, actor) {
  assertCanWrite(actor)
  const data = await validateCreate(input, actor)
  const row = await FollowUp.create({
    reminder_number: await FollowUp.nextNumber(),
    ...data,
    status: 'scheduled',
    created_by_user_id: actor._id,
  })
  return findFollowUp(row._id.toString(), actor)
}

export async function generateFromPrescription(prescriptionId, actor) {
  assertCanWrite(actor)
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const rx = await findPrescription(prescriptionId, actor)
  if (!rx) throw httpError('Prescription not found', 404)
  if (rx.status !== 'issued') {
    throw httpError('Only issued prescriptions can generate medicine reminders', 400)
  }

  const created = []
  for (let index = 0; index < (rx.items || []).length; index += 1) {
    const item = rx.items[index]
    const exists = await FollowUp.findOne({
      prescription_id: prescriptionId,
      medicine_name: item.medicine_name,
      status: 'scheduled',
    })
    if (exists) continue

    const dueAt = new Date(Date.now() + (index + 1) * 3600 * 1000)
    const reminder = await createFollowUp(
      {
        patient_id: rx.patient_id,
        type: 'medicine',
        title: `Medicine reminder: ${item.medicine_name}`,
        message: `Take ${item.medicine_name} (${item.dosage}), ${item.frequency}, for ${item.duration}.${item.instructions ? ` ${item.instructions}` : ''}`,
        due_at: dueAt.toISOString(),
        prescription_id: prescriptionId,
        medicine_name: item.medicine_name,
        dosage: item.dosage,
        frequency: item.frequency,
      },
      actor,
    )
    created.push(reminder)
  }

  return {
    prescription_id: prescriptionId,
    created_count: created.length,
    reminders: created,
    disclaimer: DISCLAIMER,
  }
}

export async function generateFromAppointment(appointmentId, actor) {
  assertCanWrite(actor)
  if (!mongoose.isValidObjectId(appointmentId)) throw httpError('Appointment not found', 404)
  const appt = await Appointment.findById(appointmentId)
  if (!appt) throw httpError('Appointment not found', 404)
  const patient = await Patient.findById(appt.patient_id)
  const doctor = await Doctor.findById(appt.doctor_id)
  if (actor.role === 'patient' && String(patient?.user_id) !== String(actor._id)) {
    throw httpError('Forbidden', 403)
  }
  if (appt.status === 'cancelled') {
    throw httpError('Cannot create reminder for a cancelled appointment', 400)
  }

  const exists = await FollowUp.findOne({
    appointment_id: appointmentId,
    status: 'scheduled',
    type: 'appointment',
  })
  if (exists) throw httpError('An open appointment reminder already exists', 409)

  const scheduled = new Date(appt.scheduled_at).getTime()
  const dueAt = new Date(Math.max(Date.now() + 300000, scheduled - 3600000))

  const reminder = await createFollowUp(
    {
      patient_id: appt.patient_id.toString(),
      type: 'appointment',
      title: `Appointment reminder: ${appt.appointment_number}`,
      message: `Upcoming visit with ${doctor?.full_name || 'your doctor'} on ${formatDateTime(appt.scheduled_at)}. Please arrive a few minutes early.`,
      due_at: dueAt.toISOString(),
      appointment_id: appointmentId,
    },
    actor,
  )

  return {
    appointment_id: appointmentId,
    reminder,
    disclaimer: DISCLAIMER,
  }
}

export async function ensureRevisitFromAppointment(apptMapped, actor) {
  const revisitOn = apptMapped?.suggested_revisit_on
  if (!revisitOn) return null

  const appointmentId = apptMapped.id
  const dueAt = new Date(`${revisitOn}T09:00:00`)
  const extra = String(apptMapped.revisit_notes || '').trim()
  const title = `Revisit recommended: ${revisitOn}`
  const message = `Your doctor suggested a follow-up visit on ${revisitOn} after appointment ${apptMapped.appointment_number || ''}.${extra ? ` ${extra}` : ''} This is a reminder, not a medical diagnosis.`

  const existing = await FollowUp.findOne({
    appointment_id: appointmentId,
    type: 'revisit',
    status: 'scheduled',
  })
  if (existing) {
    existing.title = title
    existing.message = message
    existing.due_at = dueAt
    await existing.save()
    return findFollowUp(existing._id.toString(), actor)
  }

  return createFollowUp(
    {
      patient_id: apptMapped.patient_id,
      type: 'revisit',
      title,
      message,
      due_at: dueAt.toISOString(),
      appointment_id: appointmentId,
    },
    actor,
  )
}

export async function completeFollowUp(id, actor) {
  const reminder = await findFollowUp(id, actor)
  if (!reminder) throw httpError('Reminder not found', 404)
  if (reminder.status !== 'scheduled') return reminder
  await FollowUp.findByIdAndUpdate(id, {
    status: 'completed',
    completed_at: new Date(),
  })
  return findFollowUp(id, actor)
}

export async function cancelFollowUp(id, actor) {
  assertCanWrite(actor)
  const reminder = await findFollowUp(id, actor)
  if (!reminder) throw httpError('Reminder not found', 404)
  if (reminder.status === 'cancelled') return reminder
  await FollowUp.findByIdAndUpdate(id, { status: 'cancelled' })
  return findFollowUp(id, actor)
}

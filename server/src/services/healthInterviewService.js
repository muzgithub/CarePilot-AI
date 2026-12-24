import mongoose from 'mongoose'
import crypto from 'crypto'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Assignment } from '../models/Assignment.js'
import { Doctor } from '../models/Doctor.js'
import { HealthInterview } from '../models/HealthInterview.js'
import { Patient } from '../models/Patient.js'
import { canAccessPatient, doctorAccessiblePatientIds } from './patientService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const INTAKE_STORAGE_DIR = path.resolve(__dirname, '../../storage/intake')
const INTAKE_ALLOWED_EXT = [
  'pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff',
  'txt', 'md', 'doc', 'docx', 'rtf', 'odt',
]
const MAX_BYTES = 8 * 1024 * 1024

async function saveIntakeFile(file) {
  if (!file?.buffer?.length) throw validationError({ file: 'File is required.' })
  if (file.size > MAX_BYTES) throw validationError({ file: 'File must be 8MB or less.' })
  const original = file.originalname || 'document.pdf'
  const ext = path.extname(original).replace('.', '').toLowerCase()
  if (!INTAKE_ALLOWED_EXT.includes(ext)) {
    throw validationError({ file: `Allowed: ${INTAKE_ALLOWED_EXT.join(', ')}` })
  }
  await fs.mkdir(INTAKE_STORAGE_DIR, { recursive: true })
  const safeName = `intake_${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}_${crypto.randomBytes(4).toString('hex')}.${ext}`
  const dest = path.join(INTAKE_STORAGE_DIR, safeName)
  await fs.writeFile(dest, file.buffer)
  return { dest, ext, original, relativePath: `storage/intake/${safeName}`, mime: file.mimetype || null }
}

/** OCR prefill for symptom intake form (does not create interview). */
export async function ocrPrefillInterviewDocument(actor, file, { doc_type = 'general' } = {}) {
  if (actor.role === 'medical') throw httpError('Forbidden', 403)
  if (!file) throw validationError({ file: 'Upload a prescription, lab report, or medical document image/PDF.' })

  const saved = await saveIntakeFile(file)
  const {
    extractDocumentContent,
    parseIntakeFromDocument,
  } = await import('./documentExtractService.js')

  const kind = doc_type === 'prescription' ? 'prescription' : doc_type === 'lab' ? 'lab' : 'intake'
  const extracted = await extractDocumentContent(saved.dest, saved.ext, saved.mime, kind)
  const prefill = await parseIntakeFromDocument(extracted.text, doc_type)

  return {
    doc_type,
    file_name: saved.original,
    extracted_text: extracted.text,
    extraction_source: extracted.source,
    prefill,
    disclaimer: DISCLAIMER,
  }
}

async function processIntakeAttachments(files = [], docTypes = []) {
  if (!files.length) return { attachments: [], ocr_lab_items: [], ocr_unavailable_medicines: [], ocr_unavailable_tests: [] }

  const {
    extractDocumentContent,
    parseIntakeFromDocument,
  } = await import('./documentExtractService.js')

  const attachments = []
  let ocr_lab_items = []
  let ocr_unavailable_medicines = []
  let ocr_unavailable_tests = []

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i]
    const doc_type = docTypes[i] || 'general'
    const saved = await saveIntakeFile(file)
    const kind = doc_type === 'prescription' ? 'prescription' : doc_type === 'lab' ? 'lab' : 'intake'
    const extracted = await extractDocumentContent(saved.dest, saved.ext, saved.mime, kind)
    const prefill = await parseIntakeFromDocument(extracted.text, doc_type)

    attachments.push({
      file_name: saved.original,
      stored_path: saved.relativePath,
      mime_type: saved.mime,
      doc_type,
      extracted_text: extracted.text || null,
      extraction_source: extracted.source || 'none',
    })
    ocr_lab_items = [...ocr_lab_items, ...(prefill.lab_items || [])]
    ocr_unavailable_medicines = [...ocr_unavailable_medicines, ...(prefill.unavailable_medicines || [])]
    ocr_unavailable_tests = [...ocr_unavailable_tests, ...(prefill.unavailable_tests || [])]
  }

  return { attachments, ocr_lab_items, ocr_unavailable_medicines, ocr_unavailable_tests }
}

function formatDateTime(value) {
  if (!value) return null
  const d = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(d.getTime())) return null
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`
}

function mapBooking(appt, doctor) {
  if (!appt) return null
  return {
    appointment_id: appt._id.toString(),
    appointment_number: appt.appointment_number,
    doctor_id: appt.doctor_id.toString(),
    doctor_name: doctor?.full_name || null,
    doctor_department: doctor?.department || null,
    scheduled_at: formatDateTime(appt.scheduled_at),
    status: appt.status,
  }
}

function mapAssignment(assign, doctor) {
  if (!assign) return null
  return {
    id: assign._id.toString(),
    doctor_id: assign.doctor_id.toString(),
    doctor_name: doctor?.full_name || null,
    doctor_department: doctor?.department || assign.recommended_department || null,
    health_interview_id: assign.health_interview_id
      ? assign.health_interview_id.toString()
      : null,
    status: assign.status,
  }
}

/**
 * Interview is "doctor booked" when a scheduled/completed visit is linked to it
 * (health_interview_id), or via interview-linked assignment + matching visit.
 */
function resolveBookingForInterview(interview, assignments, appointments, doctorById) {
  const interviewId = interview._id.toString()
  const patientId = interview.patient_id.toString()

  const linkedAppt =
    appointments.find(
      (a) =>
        String(a.patient_id) === patientId &&
        a.health_interview_id &&
        String(a.health_interview_id) === interviewId,
    ) ||
    appointments.find((a) => {
      const notes = String(a.notes || '')
      return (
        String(a.patient_id) === patientId &&
        notes.includes(`interview ${interviewId}`)
      )
    }) ||
    null

  const linkedAssign =
    assignments.find(
      (a) =>
        String(a.patient_id) === patientId &&
        a.health_interview_id &&
        String(a.health_interview_id) === interviewId,
    ) || null

  if (linkedAppt) {
    const assign =
      linkedAssign ||
      assignments.find(
        (a) =>
          String(a.patient_id) === patientId &&
          String(a.doctor_id) === String(linkedAppt.doctor_id),
      ) ||
      null
    return {
      assignment: mapAssignment(assign, assign ? doctorById[assign.doctor_id.toString()] : null),
      booking: mapBooking(linkedAppt, doctorById[linkedAppt.doctor_id.toString()]),
    }
  }

  if (linkedAssign) {
    const match = appointments.find(
      (a) =>
        String(a.patient_id) === patientId &&
        String(a.doctor_id) === String(linkedAssign.doctor_id) &&
        ((a.health_interview_id && String(a.health_interview_id) === interviewId) ||
          String(a.notes || '').includes(`interview ${interviewId}`)),
    )
    if (match) {
      return {
        assignment: mapAssignment(linkedAssign, doctorById[linkedAssign.doctor_id.toString()]),
        booking: mapBooking(match, doctorById[match.doctor_id.toString()]),
      }
    }
    return {
      assignment: mapAssignment(linkedAssign, doctorById[linkedAssign.doctor_id.toString()]),
      booking: null,
    }
  }

  const activeAssign = assignments.find((a) => String(a.patient_id) === patientId) || null
  return {
    assignment: mapAssignment(
      activeAssign,
      activeAssign ? doctorById[activeAssign.doctor_id.toString()] : null,
    ),
    booking: null,
  }
}

async function loadAssignmentAndBookingExtras(interviewDocs) {
  const patientIds = [...new Set(interviewDocs.map((r) => r.patient_id.toString()))]
  if (!patientIds.length) return { byInterviewId: {} }

  const [assignments, appointments] = await Promise.all([
    Assignment.find({
      patient_id: { $in: patientIds },
      status: 'active',
    }).sort({ created_at: -1 }),
    Appointment.find({
      patient_id: { $in: patientIds },
      status: { $in: ['scheduled', 'completed'] },
    }).sort({ scheduled_at: -1 }),
  ])

  const doctorIds = [
    ...new Set([
      ...assignments.map((a) => a.doctor_id.toString()),
      ...appointments.map((a) => a.doctor_id.toString()),
    ]),
  ]
  const doctors = await Doctor.find({ _id: { $in: doctorIds } })
  const doctorById = Object.fromEntries(doctors.map((d) => [d._id.toString(), d]))

  const byInterviewId = {}
  for (const interview of interviewDocs) {
    byInterviewId[interview._id.toString()] = resolveBookingForInterview(
      interview,
      assignments,
      appointments,
      doctorById,
    )
  }
  return { byInterviewId }
}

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

function buildCoordinatorSummary(data) {
  return [
    'Care coordinator intake summary (not a diagnosis).',
    `Symptoms: ${data.symptoms}`,
    `Duration: ${data.symptom_duration}`,
    `Allergies: ${data.allergies}`,
    `Medical history: ${data.medical_history}`,
    `Current medicines: ${data.current_medicines}`,
    `Lifestyle — diet: ${data.diet}; exercise: ${data.exercise}; sleep: ${data.sleep_hours ?? 'n/a'}h; water: ${data.water_intake_liters ?? 'n/a'}L; smoking: ${data.smoking}; alcohol: ${data.alcohol}; stress: ${data.stress_level}.`,
    DISCLAIMER,
  ].join(' ')
}

function validateInput(input) {
  const errors = {}
  const patientId = String(input.patient_id || '').trim()
  const symptoms = String(input.symptoms || '').trim()
  const duration = String(input.symptom_duration || '').trim()
  const allergies = String(input.allergies || '').trim()
  const history = String(input.medical_history || '').trim()
  const medicines = String(input.current_medicines || '').trim()
  const diet = String(input.diet || '').trim()
  const exercise = String(input.exercise || '').trim()
  let sleep = input.sleep_hours
  let water = input.water_intake_liters
  const smoking = String(input.smoking || 'no').toLowerCase().trim()
  const alcohol = String(input.alcohol || 'no').toLowerCase().trim()
  const stress = String(input.stress_level || 'moderate').toLowerCase().trim()

  if (!patientId || patientId === 'NaN' || !mongoose.isValidObjectId(patientId)) {
    errors.patient_id = 'Patient is required.'
  }
  if (!symptoms || symptoms.length < 3) {
    errors.symptoms = 'Please describe symptoms (min 3 characters).'
  }
  if (!duration) errors.symptom_duration = 'Symptom duration is required.'

  if (sleep !== null && sleep !== undefined && sleep !== '') {
    sleep = Number(sleep)
    if (Number.isNaN(sleep) || sleep < 0 || sleep > 24) {
      errors.sleep_hours = 'Sleep hours must be between 0 and 24.'
    }
  } else {
    sleep = null
  }

  if (water !== null && water !== undefined && water !== '') {
    water = Number(water)
    if (Number.isNaN(water) || water < 0 || water > 20) {
      errors.water_intake_liters = 'Water intake must be between 0 and 20 liters.'
    }
  } else {
    water = null
  }

  if (!['no', 'occasional', 'daily'].includes(smoking)) errors.smoking = 'Invalid smoking value.'
  if (!['no', 'occasional', 'frequent'].includes(alcohol)) errors.alcohol = 'Invalid alcohol value.'
  if (!['low', 'moderate', 'high'].includes(stress)) errors.stress_level = 'Invalid stress level.'

  if (Object.keys(errors).length) throw validationError(errors)

  return {
    patient_id: patientId,
    symptoms,
    symptom_duration: duration,
    allergies: allergies || 'None reported',
    medical_history: history || 'None reported',
    current_medicines: medicines || 'None reported',
    diet: diet || 'Not provided',
    exercise: exercise || 'Not provided',
    sleep_hours: sleep,
    water_intake_liters: water,
    smoking,
    alcohol,
    stress_level: stress,
  }
}

async function assertCanAccessPatient(actor, patientId) {
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)
  return patient
}

export async function canAccessInterview(actor, interviewDoc, patientDoc) {
  if (['admin', 'navigator', 'medical'].includes(actor.role)) return true
  if (actor.role === 'patient') {
    return patientDoc?.user_id && String(patientDoc.user_id) === String(actor._id)
  }
  if (actor.role === 'doctor') {
    return (await doctorAccessiblePatientIds(actor._id)).some(
      (id) => id.toString() === String(interviewDoc.patient_id),
    )
  }
  return false
}

export async function listHealthInterviews(actor, { patientId, page = 1, perPage = 10 } = {}) {
  page = Math.max(1, Number(page) || 1)
  perPage = Math.min(50, Math.max(5, Number(perPage) || 10))

  const filter = {}

  if (actor.role === 'patient') {
    const mine = await Patient.find({ user_id: actor._id }).select('_id')
    filter.patient_id = { $in: mine.map((p) => p._id) }
  } else if (actor.role === 'doctor') {
    const ids = await doctorAccessiblePatientIds(actor._id)
    filter.patient_id = { $in: ids }
  }
  // admin / navigator / medical — see all (optionally filtered by patientId)

  if (patientId) {
    if (!mongoose.isValidObjectId(patientId)) throw httpError('Invalid patient id', 422)
    await assertCanAccessPatient(actor, patientId)
    filter.patient_id = new mongoose.Types.ObjectId(patientId)
  }

  const [total, rows] = await Promise.all([
    HealthInterview.countDocuments(filter),
    HealthInterview.find(filter)
      .sort({ created_at: -1, _id: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
  ])

  const patientIds = [...new Set(rows.map((r) => r.patient_id.toString()))]
  const patients = await Patient.find({ _id: { $in: patientIds } })
  const byId = Object.fromEntries(patients.map((p) => [p._id.toString(), p]))
  const { byInterviewId } = await loadAssignmentAndBookingExtras(rows)

  return {
    items: rows.map((r) => {
      const json = r.toPublicJSON(byId[r.patient_id.toString()])
      const extras = byInterviewId[r._id.toString()] || { assignment: null, booking: null }
      json.assignment = extras.assignment
      json.booking = extras.booking
      json.doctor_booked = Boolean(extras.booking)
      return json
    }),
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
    disclaimer: DISCLAIMER,
  }
}

export async function findHealthInterview(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const interview = await HealthInterview.findById(id)
  if (!interview) return null
  const patient = await Patient.findById(interview.patient_id)
  if (!(await canAccessInterview(actor, interview, patient))) {
    throw httpError('Forbidden', 403)
  }
  const json = interview.toPublicJSON(patient)
  json.disclaimer = DISCLAIMER
  const { byInterviewId } = await loadAssignmentAndBookingExtras([interview])
  const extras = byInterviewId[interview._id.toString()] || { assignment: null, booking: null }
  json.assignment = extras.assignment
  json.booking = extras.booking
  json.doctor_booked = Boolean(extras.booking)
  json.patient = patient
    ? {
        id: patient._id.toString(),
        patient_code: patient.patient_code,
        full_name: patient.full_name,
        email: patient.email,
        phone: patient.phone,
        date_of_birth: patient.date_of_birth
          ? patient.date_of_birth.toISOString().slice(0, 10)
          : null,
        gender: patient.gender,
        blood_group: patient.blood_group,
        address: patient.address,
        allergies: patient.allergies,
        medical_history: patient.medical_history,
      }
    : null
  return json
}

export async function createHealthInterview(input, actor, { files = [], doc_types = [] } = {}) {
  if (actor.role === 'medical') {
    throw httpError('Forbidden', 403)
  }
  const data = validateInput(input)
  await assertCanAccessPatient(actor, data.patient_id)

  const ocrMeta = await processIntakeAttachments(files, doc_types)

  // Merge OCR prefill into text fields when form fields are empty
  if (files.length && ocrMeta.attachments.length) {
    const lastExtract = ocrMeta.attachments[ocrMeta.attachments.length - 1]?.extracted_text || ''
    if (lastExtract) {
      const { parseIntakeFromDocument } = await import('./documentExtractService.js')
      const prefill = await parseIntakeFromDocument(lastExtract, doc_types[0] || 'general')
      if (!data.symptoms || data.symptoms.length < 3) data.symptoms = prefill.symptoms || data.symptoms
      if (!data.symptom_duration) data.symptom_duration = prefill.symptom_duration || data.symptom_duration
      if (data.allergies === 'None reported' && prefill.allergies) data.allergies = prefill.allergies
      if (data.medical_history === 'None reported' && prefill.medical_history) data.medical_history = prefill.medical_history
      if (data.current_medicines === 'None reported' && prefill.current_medicines) {
        data.current_medicines = prefill.current_medicines
      }
    }
  }

  const coordinator_summary = buildCoordinatorSummary(data)
  const interview = await HealthInterview.create({
    ...data,
    created_by_user_id: actor._id,
    coordinator_summary,
    status: 'submitted',
    attachments: ocrMeta.attachments,
    ocr_lab_items: ocrMeta.ocr_lab_items,
    ocr_unavailable_medicines: ocrMeta.ocr_unavailable_medicines,
    ocr_unavailable_tests: ocrMeta.ocr_unavailable_tests,
  })

  return findHealthInterview(interview._id, actor)
}

export { DISCLAIMER }

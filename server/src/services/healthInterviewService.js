import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { HealthInterview } from '../models/HealthInterview.js'
import { Patient } from '../models/Patient.js'
import { canAccessPatient, doctorAccessiblePatientIds } from './patientService.js'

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

  const total = await HealthInterview.countDocuments(filter)
  const rows = await HealthInterview.find(filter)
    .sort({ created_at: -1, _id: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)

  const patientIds = [...new Set(rows.map((r) => r.patient_id.toString()))]
  const patients = await Patient.find({ _id: { $in: patientIds } })
  const byId = Object.fromEntries(patients.map((p) => [p._id.toString(), p]))

  return {
    items: rows.map((r) => r.toPublicJSON(byId[r.patient_id.toString()])),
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

export async function createHealthInterview(input, actor) {
  if (actor.role === 'medical') {
    throw httpError('Forbidden', 403)
  }
  const data = validateInput(input)
  await assertCanAccessPatient(actor, data.patient_id)

  const coordinator_summary = buildCoordinatorSummary(data)
  const interview = await HealthInterview.create({
    ...data,
    created_by_user_id: actor._id,
    coordinator_summary,
    status: 'submitted',
  })

  return findHealthInterview(interview._id, actor)
}

export { DISCLAIMER }

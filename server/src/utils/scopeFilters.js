import mongoose from 'mongoose'
import { Doctor } from '../models/Doctor.js'
import { Patient } from '../models/Patient.js'
import { canAccessPatient, doctorAccessiblePatientIds } from '../services/patientService.js'

function httpError(message, status) {
  const err = new Error(message)
  err.status = status
  return err
}

/**
 * Apply patient_id scoping so patients/doctors cannot escalate via query params.
 * Mutates `filter`.
 */
export async function applyPatientIdScope(actor, filter, queryPatientId) {
  const requested =
    queryPatientId && mongoose.isValidObjectId(queryPatientId) ? String(queryPatientId) : null

  if (actor.role === 'patient') {
    const mine = await Patient.find({ user_id: actor._id }).select('_id')
    const allowed = new Set(mine.map((p) => p._id.toString()))
    if (requested) {
      if (!allowed.has(requested)) throw httpError('Forbidden', 403)
      filter.patient_id = requested
    } else {
      filter.patient_id = { $in: mine.map((p) => p._id) }
    }
    return
  }

  if (actor.role === 'doctor') {
    const allowedIds = await doctorAccessiblePatientIds(actor._id)
    const allowed = new Set(allowedIds.map((id) => id.toString()))
    if (requested) {
      if (!allowed.has(requested)) throw httpError('Forbidden', 403)
      filter.patient_id = requested
    }
    // Do not default-scope here — callers that need patient scope (e.g. reports) set it themselves.
    return
  }

  if (requested) {
    const patient = await Patient.findById(requested)
    if (!patient) throw httpError('Patient not found', 404)
    if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)
    filter.patient_id = requested
  }
}

/**
 * Doctors may only query their own doctor_id. Admins may filter any.
 * Returns { doctor } for the acting doctor profile when role is doctor.
 */
export async function applyDoctorIdScope(actor, filter, queryDoctorId) {
  if (actor.role === 'doctor') {
    const doctor = await Doctor.findOne({ user_id: actor._id })
    if (!doctor) {
      return { doctor: null, empty: true }
    }
    filter.doctor_id = doctor._id
    return { doctor, empty: false }
  }

  if (queryDoctorId && mongoose.isValidObjectId(queryDoctorId)) {
    filter.doctor_id = queryDoctorId
  }
  return { doctor: null, empty: false }
}

import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Assignment } from '../models/Assignment.js'
import { Doctor } from '../models/Doctor.js'
import { Patient } from '../models/Patient.js'
import { canAccessPatient } from './patientService.js'
import { findDoctorsForDepartment } from './doctorMatchService.js'
import { findHealthInterview } from './healthInterviewService.js'
import { ensureGeminiRecommendation, findRecommendationByInterview } from './specialistRecommendationService.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function mapAssignment(row, extras = {}) {
  return {
    id: row._id.toString(),
    patient_id: row.patient_id.toString(),
    doctor_id: row.doctor_id.toString(),
    health_interview_id: row.health_interview_id ? row.health_interview_id.toString() : null,
    recommended_department: row.recommended_department || null,
    notes: row.notes || null,
    status: row.status,
    created_at: row.created_at,
    updated_at: row.updated_at,
    ...extras,
  }
}

export async function suggestionsForInterview(interviewId, actor) {
  if (!['admin', 'navigator'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }

  const interview = await findHealthInterview(interviewId, actor)
  if (!interview) throw httpError('Health interview not found', 404)

  const recommendation = await ensureGeminiRecommendation(interviewId, actor)
  const department = recommendation?.department || null
  const matched = await findDoctorsForDepartment(department, { limit: 20 })

  return {
    interview_id: interviewId,
    patient_id: interview.patient_id,
    patient_name: interview.patient_name,
    patient_code: interview.patient_code,
    recommendation,
    suggested_department: department,
    match_mode: matched.match_mode,
    empty_reason: matched.empty_reason,
    suggested_doctors: matched.doctors.map((d) => d.toPublicJSON({ withHours: false })),
    disclaimer: DISCLAIMER,
  }
}

export async function assignDoctor(input, actor, options = {}) {
  const allowPatientSelf = Boolean(options.allowPatientSelf)
  const isStaff = ['admin', 'navigator'].includes(actor.role)
  const isPatient = actor.role === 'patient'

  if (!isStaff && !(allowPatientSelf && isPatient)) {
    throw httpError('Forbidden', 403)
  }

  const patientId = String(input.patient_id || '').trim()
  const doctorId = String(input.doctor_id || '').trim()
  const interviewId = input.health_interview_id
    ? String(input.health_interview_id).trim()
    : null
  const notes = String(input.notes || '').trim()
  let department = String(input.recommended_department || '').trim()

  const errors = {}
  if (!patientId || !mongoose.isValidObjectId(patientId)) errors.patient_id = 'Patient is required.'
  if (!doctorId || !mongoose.isValidObjectId(doctorId)) errors.doctor_id = 'Doctor is required.'
  if (Object.keys(errors).length) throw httpError('Validation failed', 422, errors)

  if (isPatient) {
    const mine = await Patient.findOne({ user_id: actor._id })
    if (!mine || String(mine._id) !== String(patientId)) {
      throw httpError('Forbidden', 403)
    }
  }

  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)

  const doctor = await Doctor.findById(doctorId)
  if (!doctor || !doctor.is_active) throw httpError('Doctor not found or inactive', 404)
  if (!doctor.user_id) {
    throw httpError(
      'This doctor has no login account. Create the doctor with a password before assigning patients.',
      422,
      { doctor_id: 'Doctor must have a login (user_id) so they can see assigned patients.' },
    )
  }

  if (!department && interviewId && mongoose.isValidObjectId(interviewId)) {
    const rec = await findRecommendationByInterview(interviewId, actor)
    department = rec?.department || doctor.department
  }
  if (!department) department = doctor.department

  await Assignment.updateMany(
    { patient_id: patientId, status: 'active' },
    { $set: { status: 'released' } },
  )

  const row = await Assignment.create({
    patient_id: patientId,
    doctor_id: doctorId,
    health_interview_id:
      interviewId && mongoose.isValidObjectId(interviewId) ? interviewId : null,
    recommended_department: department,
    notes: notes || null,
    status: 'active',
  })

  try {
    const { deliverToUser } = await import('./notificationService.js')
    const dept = department || doctor.department || 'care'
    if (patient.user_id) {
      await deliverToUser({
        user_id: patient.user_id,
        channel: 'in_app',
        title: 'Doctor assigned',
        body: isPatient
          ? `You selected ${doctor.full_name} (${dept}). Your visit is being booked.`
          : `${doctor.full_name} (${dept}) is now your assigned clinician. You can book a visit from Appointments.`,
        priority: 'urgent',
        show_toast: true,
        also_email: true,
        cta_url: '/app/appointments',
        cta_label: 'View visits',
      })
    }
    if (doctor.user_id) {
      await deliverToUser({
        user_id: doctor.user_id,
        channel: 'in_app',
        title: 'New patient assignment',
        body: `${patient.full_name} (${patient.patient_code || 'patient'}) was assigned to you for ${dept}.`,
        priority: 'urgent',
        show_toast: true,
        also_email: true,
        cta_url: '/app/doctor-dashboard',
        cta_label: 'Open desk',
      })
    }
  } catch {
    // never break assign flow
  }

  return mapAssignment(row, {
    doctor_name: doctor.full_name,
    patient_name: patient.full_name,
    patient_code: patient.patient_code,
  })
}

/** Active assignment for the logged-in patient (book-page preference). */
export async function findMyActiveAssignment(actor) {
  if (actor.role !== 'patient') {
    throw httpError('Forbidden', 403)
  }
  const patient = await Patient.findOne({ user_id: actor._id })
  if (!patient) return null

  const row = await Assignment.findOne({ patient_id: patient._id, status: 'active' }).sort({
    created_at: -1,
  })
  if (!row) return null

  const doctor = await Doctor.findById(row.doctor_id)
  return mapAssignment(row, {
    doctor_name: doctor?.full_name || null,
    doctor_department: doctor?.department || null,
    patient_name: patient.full_name,
    patient_code: patient.patient_code,
  })
}

/** Active assignment for a patient — any role that can access that patient. */
export async function findActiveAssignmentForPatient(patientId, actor) {
  if (!patientId || !mongoose.isValidObjectId(patientId)) {
    throw httpError('Patient is required', 422)
  }
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)

  const row = await Assignment.findOne({ patient_id: patient._id, status: 'active' }).sort({
    created_at: -1,
  })
  if (!row) return null

  const doctor = await Doctor.findById(row.doctor_id)
  return mapAssignment(row, {
    doctor_name: doctor?.full_name || null,
    doctor_department: doctor?.department || null,
    doctor_code: doctor?.doctor_code || null,
    patient_name: patient.full_name,
    patient_code: patient.patient_code,
  })
}

import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Assignment } from '../models/Assignment.js'
import { Doctor } from '../models/Doctor.js'
import { DoctorReferral } from '../models/DoctorReferral.js'
import { Patient } from '../models/Patient.js'
import { bookAppointment, getSlots } from './appointmentService.js'
import { canAccessPatient } from './patientService.js'
import { deliverToUser, notifyAdmins } from './notificationService.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function mapReferral(row, fromDoctor = null, toDoctor = null, patient = null) {
  return {
    id: row._id.toString(),
    patient_id: row.patient_id.toString(),
    patient_name: patient?.full_name || null,
    patient_code: patient?.patient_code || null,
    from_doctor_id: row.from_doctor_id.toString(),
    from_doctor_name: fromDoctor?.full_name || null,
    to_doctor_id: row.to_doctor_id.toString(),
    to_doctor_name: toDoctor?.full_name || null,
    to_doctor_department: toDoctor?.department || null,
    source_appointment_id: row.source_appointment_id
      ? row.source_appointment_id.toString()
      : null,
    health_interview_id: row.health_interview_id ? row.health_interview_id.toString() : null,
    reason: row.reason,
    department: row.department,
    status: row.status,
    booked_appointment_id: row.booked_appointment_id
      ? row.booked_appointment_id.toString()
      : null,
    created_at: row.created_at,
    disclaimer: DISCLAIMER,
  }
}

export async function doctorHasIncomingReferral(doctorId, patientId) {
  const row = await DoctorReferral.findOne({
    to_doctor_id: doctorId,
    patient_id: patientId,
    status: { $in: ['suggested', 'booked'] },
  })
  return Boolean(row)
}

/** List doctors the referring doctor can suggest (same clinic, not self). */
export async function listSuggestableDoctors(actor, patientId) {
  if (actor.role !== 'doctor' && !['admin', 'navigator'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  if (!mongoose.isValidObjectId(patientId)) {
    throw httpError('Validation failed', 422, { patient_id: 'Patient is required.' })
  }
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)

  let excludeId = null
  if (actor.role === 'doctor') {
    const me = await Doctor.findOne({ user_id: actor._id })
    if (!me) throw httpError('Doctor profile not found', 404)
    excludeId = me._id.toString()
  }

    const doctors = await Doctor.find({ is_active: true }).sort({ full_name: 1 }).limit(100)

  return {
    items: doctors
      .filter((d) => !excludeId || d._id.toString() !== excludeId)
      .map((d) => ({
        id: d._id.toString(),
        doctor_code: d.doctor_code,
        full_name: d.full_name,
        department: d.department,
        consultation_fee: d.consultation_fee,
      })),
    disclaimer: DISCLAIMER,
  }
}

/**
 * After a visit (or for accessible patient): suggest another doctor and optionally book a slot.
 */
export async function suggestAndBookDoctor(actor, input = {}) {
  if (!['doctor', 'admin', 'navigator'].includes(actor.role)) throw httpError('Forbidden', 403)

  const patientId = String(input.patient_id || '').trim()
  const toDoctorId = String(input.to_doctor_id || '').trim()
  const scheduledAt = String(input.scheduled_at || '').trim()
  const reason = String(input.reason || '').trim() || null
  const sourceAppointmentId = String(input.source_appointment_id || '').trim() || null

  if (!mongoose.isValidObjectId(patientId)) {
    throw httpError('Validation failed', 422, { patient_id: 'Patient is required.' })
  }
  if (!mongoose.isValidObjectId(toDoctorId)) {
    throw httpError('Validation failed', 422, { to_doctor_id: 'Target doctor is required.' })
  }

  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)

  const toDoctor = await Doctor.findById(toDoctorId)
  if (!toDoctor) throw httpError('Target doctor not found', 404)

  let fromDoctor = null
  if (actor.role === 'doctor') {
    fromDoctor = await Doctor.findOne({ user_id: actor._id })
    if (!fromDoctor) throw httpError('Doctor profile not found', 404)
    if (fromDoctor._id.toString() === toDoctorId) {
      throw httpError('Validation failed', 422, { to_doctor_id: 'Cannot refer to yourself.' })
    }
  } else if (input.from_doctor_id && mongoose.isValidObjectId(input.from_doctor_id)) {
    fromDoctor = await Doctor.findById(input.from_doctor_id)
  } else {
    // Admin: use source appointment doctor or first active assignment
    if (sourceAppointmentId && mongoose.isValidObjectId(sourceAppointmentId)) {
      const appt = await Appointment.findById(sourceAppointmentId)
      if (appt) fromDoctor = await Doctor.findById(appt.doctor_id)
    }
    if (!fromDoctor) {
      const asg = await Assignment.findOne({ patient_id: patientId, status: 'active' })
      if (asg) fromDoctor = await Doctor.findById(asg.doctor_id)
    }
  }
  if (!fromDoctor) throw httpError('Validation failed', 422, { from_doctor_id: 'Referring doctor required.' })

  let healthInterviewId = null
  if (sourceAppointmentId && mongoose.isValidObjectId(sourceAppointmentId)) {
    const src = await Appointment.findById(sourceAppointmentId)
    if (src?.health_interview_id) healthInterviewId = src.health_interview_id
  }

  const referral = await DoctorReferral.create({
    patient_id: patientId,
    from_doctor_id: fromDoctor._id,
    to_doctor_id: toDoctor._id,
    source_appointment_id:
      sourceAppointmentId && mongoose.isValidObjectId(sourceAppointmentId)
        ? sourceAppointmentId
        : null,
    health_interview_id: healthInterviewId,
    reason,
    department: toDoctor.department || null,
    status: 'suggested',
    created_by_user_id: actor._id,
  })

  // Activate assignment for referred doctor (so they can open the patient)
  await Assignment.findOneAndUpdate(
    { patient_id: patientId, doctor_id: toDoctor._id, status: 'active' },
    {
      $setOnInsert: {
        patient_id: patientId,
        doctor_id: toDoctor._id,
        health_interview_id: healthInterviewId,
        recommended_department: toDoctor.department || null,
        notes: reason || `Referred by ${fromDoctor.full_name}`,
        status: 'active',
      },
    },
    { upsert: true, new: true },
  )

  let appointment = null
  if (scheduledAt) {
    appointment = await bookAppointment(
      {
        patient_id: patientId,
        doctor_id: toDoctorId,
        scheduled_at: scheduledAt,
        health_interview_id: healthInterviewId ? healthInterviewId.toString() : undefined,
        notes: reason || `Referral from Dr. ${fromDoctor.full_name}`,
      },
      actor,
    )
    referral.status = 'booked'
    referral.booked_appointment_id = appointment.id || appointment?._id
    await referral.save()
  }

  try {
    if (toDoctor.user_id) {
      await deliverToUser({
        user_id: toDoctor.user_id,
        channel: 'in_app',
        title: 'Patient referred to you',
        body: `${fromDoctor.full_name} referred ${patient.full_name}${reason ? ` — ${reason}` : ''}. Prior doctor reports are now visible to you.`,
        priority: 'urgent',
        also_email: true,
        cta_url: '/app/doctor-dashboard',
        cta_label: 'Open desk',
      })
    }
    if (patient.user_id) {
      await deliverToUser({
        user_id: patient.user_id,
        channel: 'in_app',
        title: 'Another doctor suggested',
        body: `${fromDoctor.full_name} suggested ${toDoctor.full_name}${appointment ? ' and booked a visit' : ''}.`,
        priority: 'normal',
        also_email: true,
        cta_url: '/app/appointments',
        cta_label: 'My visits',
      })
    }
    await notifyAdmins(
      'Doctor referral created',
      `${fromDoctor.full_name} → ${toDoctor.full_name} for ${patient.full_name}`,
      'normal',
    )
  } catch {
    /* best-effort */
  }

  return {
    referral: mapReferral(referral, fromDoctor, toDoctor, patient),
    appointment,
    slots_hint: scheduledAt
      ? null
      : 'Pick a slot with GET /api/appointments/slots then call again with scheduled_at to book.',
    disclaimer: DISCLAIMER,
  }
}

export async function listReferralsForPatient(actor, patientId) {
  if (!mongoose.isValidObjectId(patientId)) {
    throw httpError('Validation failed', 422, { patient_id: 'Patient is required.' })
  }
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)

  const rows = await DoctorReferral.find({ patient_id: patientId }).sort({ created_at: -1 }).limit(30).lean()
  const doctorIds = [
    ...new Set(rows.flatMap((row) => [row.from_doctor_id.toString(), row.to_doctor_id.toString()])),
  ]
  const doctors = doctorIds.length
    ? await Doctor.find({ _id: { $in: doctorIds } }).select('full_name department').lean()
    : []
  const doctorMap = new Map(doctors.map((doctor) => [doctor._id.toString(), doctor]))
  const items = rows.map((row) =>
    mapReferral(
      row,
      doctorMap.get(row.from_doctor_id.toString()) || null,
      doctorMap.get(row.to_doctor_id.toString()) || null,
      patient,
    ),
  )
  return { items, disclaimer: DISCLAIMER }
}

export async function getReferralSlots(actor, toDoctorId, date) {
  return getSlots(actor, toDoctorId, date)
}

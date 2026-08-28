import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Assignment } from '../models/Assignment.js'
import { Doctor } from '../models/Doctor.js'
import { HealthInterview } from '../models/HealthInterview.js'
import { LifestyleAnalysis } from '../models/LifestyleAnalysis.js'
import { Patient } from '../models/Patient.js'
import { SpecialistRecommendation } from '../models/SpecialistRecommendation.js'
import { formatDateOnly, formatDateTime, mapAppointment } from './appointmentService.js'
import { generateJson, generateJsonWithMeta, isLlmConfigured } from '../utils/gemini.js'

function httpError(message, status) {
  const err = new Error(message)
  err.status = status
  return err
}

async function resolveDoctor(actor, doctorIdOpt) {
  if (actor.role === 'doctor') {
    const doctor = await Doctor.findOne({ user_id: actor._id })
    if (!doctor) throw httpError('Doctor profile not found for this login', 404)
    return doctor
  }
  if (doctorIdOpt && mongoose.isValidObjectId(doctorIdOpt)) {
    const doctor = await Doctor.findById(doctorIdOpt)
    if (!doctor) throw httpError('Doctor not found', 404)
    return doctor
  }
  // staff default: first active doctor
  const doctor = await Doctor.findOne({ is_active: true }).sort({ created_at: 1 })
  if (!doctor) throw httpError('No doctors available', 404)
  return doctor
}

async function doctorCanAccessPatient(doctor, patientId) {
  const [assigned, appointed] = await Promise.all([
    Assignment.findOne({
      doctor_id: doctor._id,
      patient_id: patientId,
      status: 'active',
    }),
    Appointment.findOne({ doctor_id: doctor._id, patient_id: patientId }),
  ])
  return Boolean(assigned || appointed)
}

function rulesBriefing(patient, interview, lifestyle, recommendation) {
  const bullets = []
  if (interview?.symptoms) bullets.push(`Intake symptoms: ${interview.symptoms}`)
  if (lifestyle) {
    bullets.push(`Lifestyle score ${lifestyle.overall_score}/100 (${lifestyle.overall_band})`)
  }
  if (recommendation) {
    bullets.push(`Suggested department: ${recommendation.department} (${recommendation.priority})`)
  }
  if (patient.allergies) bullets.push(`Allergies: ${patient.allergies}`)
  if (!bullets.length) bullets.push('Limited prior context on file — review intake before the visit.')

  return {
    headline: `Care briefing for ${patient.full_name}`,
    text: `Navigation-style briefing (not a diagnosis). Focus on reported concerns and care routing context for ${patient.full_name}.`,
    bullets,
    source: 'rules',
    disclaimer: DISCLAIMER,
  }
}

async function llmBriefing(patient, interview, lifestyle, recommendation) {
  if (!isLlmConfigured()) return null
  const prompt = `You are CarePilot doctor briefing assistant. Never diagnose. Return JSON:
{"headline":"...","text":"...","bullets":["..."]}
Patient: ${patient.full_name}
Allergies: ${patient.allergies || 'n/a'}
History: ${patient.medical_history || 'n/a'}
Latest symptoms: ${interview?.symptoms || 'n/a'}
Duration: ${interview?.symptom_duration || 'n/a'}
Lifestyle: ${lifestyle ? `${lifestyle.overall_score}/100 ${lifestyle.overall_band}` : 'n/a'}
Department suggestion: ${recommendation?.department || 'n/a'} (${recommendation?.priority || 'n/a'})`
  const meta = await generateJsonWithMeta(prompt)
  const json = meta.data
  if (!json?.headline || !json?.text) return null
  return {
    headline: String(json.headline),
    text: String(json.text),
    bullets: Array.isArray(json.bullets) ? json.bullets.map(String) : [],
    source: meta.provider || 'gemini',
    disclaimer: DISCLAIMER,
  }
}

export async function doctorDashboardOverview(actor, { doctorId } = {}) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  const doctor = await resolveDoctor(actor, doctorId)

  const startToday = new Date()
  startToday.setHours(0, 0, 0, 0)
  const endToday = new Date()
  endToday.setHours(23, 59, 59, 999)
  const weekAgo = new Date()
  weekAgo.setDate(weekAgo.getDate() - 7)
  const now = new Date()

  const [
    todayCount,
    upcomingCount,
    assignedCount,
    completedWeek,
    todayAppts,
    upcomingAppts,
    assignments,
  ] = await Promise.all([
    Appointment.countDocuments({
      doctor_id: doctor._id,
      scheduled_at: { $gte: startToday, $lte: endToday },
      status: { $in: ['scheduled', 'completed'] },
    }),
    Appointment.countDocuments({
      doctor_id: doctor._id,
      scheduled_at: { $gte: now },
      status: 'scheduled',
    }),
    Assignment.countDocuments({ doctor_id: doctor._id, status: 'active' }),
    Appointment.countDocuments({
      doctor_id: doctor._id,
      status: 'completed',
      completed_at: { $gte: weekAgo },
    }),
    Appointment.find({
      doctor_id: doctor._id,
      scheduled_at: { $gte: startToday, $lte: endToday },
      status: { $in: ['scheduled', 'completed', 'no_show'] },
    }).sort({ scheduled_at: 1 }),
    Appointment.find({
      doctor_id: doctor._id,
      scheduled_at: { $gte: now },
      status: 'scheduled',
    })
      .sort({ scheduled_at: 1 })
      .limit(10),
    Assignment.find({ doctor_id: doctor._id, status: 'active' }).sort({ created_at: -1 }),
  ])

  const patientIds = [
    ...new Set([
      ...todayAppts.map((a) => a.patient_id.toString()),
      ...upcomingAppts.map((a) => a.patient_id.toString()),
      ...assignments.map((a) => a.patient_id.toString()),
    ]),
  ]
  const patients = await Patient.find({ _id: { $in: patientIds } })
  const pMap = Object.fromEntries(patients.map((p) => [p._id.toString(), p]))

  async function slimAppt(row) {
    const p = pMap[row.patient_id.toString()]
    return {
      id: row._id.toString(),
      appointment_number: row.appointment_number,
      scheduled_at: formatDateTime(row.scheduled_at),
      status: row.status,
      fee: row.fee,
      notes: row.notes,
      discussion_summary: row.discussion_summary,
      suggested_revisit_on: formatDateOnly(row.suggested_revisit_on),
      revisit_notes: row.revisit_notes,
      patient_id: row.patient_id.toString(),
      patient_name: p?.full_name || null,
      patient_code: p?.patient_code || null,
    }
  }

  const assigned_patients = assignments.map((a) => {
    const p = pMap[a.patient_id.toString()]
    return {
      id: a.patient_id.toString(),
      patient_code: p?.patient_code || null,
      full_name: p?.full_name || null,
      email: p?.email || null,
      phone: p?.phone || null,
      assignment_id: a._id.toString(),
      recommended_department: a.recommended_department,
      assigned_at: a.created_at,
    }
  })

  return {
    doctor: {
      id: doctor._id.toString(),
      doctor_code: doctor.doctor_code,
      full_name: doctor.full_name,
      department: doctor.department,
      specialization: doctor.specialization,
    },
    stats: [
      { key: 'today', label: 'Today', value: todayCount },
      { key: 'upcoming', label: 'Upcoming', value: upcomingCount },
      { key: 'assigned_patients', label: 'Assigned patients', value: assignedCount },
      { key: 'completed_week', label: 'Completed (7d)', value: completedWeek },
    ],
    today_appointments: await Promise.all(todayAppts.map(slimAppt)),
    upcoming_appointments: await Promise.all(upcomingAppts.map(slimAppt)),
    assigned_patients,
    disclaimer: DISCLAIMER,
  }
}

export async function patientWorkspace(actor, { patientId, doctorId, preferGemini = true } = {}) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  if (!mongoose.isValidObjectId(patientId)) throw httpError('patient_id is required', 422)

  const doctor = await resolveDoctor(actor, doctorId)
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)

  if (actor.role === 'doctor') {
    const ok = await doctorCanAccessPatient(doctor, patientId)
    if (!ok) throw httpError('Forbidden', 403)
  }

  const appts = await Appointment.find({
    doctor_id: doctor._id,
    patient_id: patientId,
  })
    .sort({ scheduled_at: -1 })
    .limit(10)

  const interview = await HealthInterview.findOne({ patient_id: patientId }).sort({
    created_at: -1,
  })
  const recentInterviews = await HealthInterview.find({ patient_id: patientId })
    .sort({ created_at: -1 })
    .limit(8)

  let lifestyle = null
  let recommendation = null
  if (interview) {
    lifestyle = await LifestyleAnalysis.findOne({ health_interview_id: interview._id }).sort({
      created_at: -1,
    })
    recommendation = await SpecialistRecommendation.findOne({
      health_interview_id: interview._id,
    }).sort({ created_at: -1 })
  }

  const interviewJson = interview
    ? {
        id: interview._id.toString(),
        symptoms: interview.symptoms,
        symptom_duration: interview.symptom_duration,
        allergies: interview.allergies,
        medical_history: interview.medical_history,
        current_medicines: interview.current_medicines,
        diet: interview.diet,
        exercise: interview.exercise,
        sleep_hours: interview.sleep_hours,
        water_intake_liters: interview.water_intake_liters,
        smoking: interview.smoking,
        alcohol: interview.alcohol,
        stress_level: interview.stress_level,
        coordinator_summary: interview.coordinator_summary,
        status: interview.status,
        created_at: interview.created_at,
      }
    : null
  const recentInterviewsJson = recentInterviews.map((row) => ({
    id: row._id.toString(),
    symptoms: row.symptoms,
    symptom_duration: row.symptom_duration,
    status: row.status,
    created_at: row.created_at,
  }))
  const lifestyleJson = lifestyle
    ? {
        id: lifestyle._id.toString(),
        overall_score: lifestyle.overall_score,
        overall_band: lifestyle.overall_band,
        summary_text: lifestyle.summary_text || null,
        source: lifestyle.source || 'rules',
      }
    : null
  const recJson = recommendation
    ? {
        id: recommendation._id.toString(),
        department: recommendation.department,
        priority: recommendation.priority,
        reason: recommendation.reason,
        source: recommendation.source,
      }
    : null

  let ai_summary = rulesBriefing(patient, interview, lifestyleJson, recJson)
  if (preferGemini) {
    const g = await llmBriefing(patient, interview, lifestyleJson, recJson)
    if (g) ai_summary = g
  }

  let reports = []
  let prescriptions = []
  let priorReportsUnlocked = false
  try {
    const { listReports } = await import('./reportService.js')
    const { doctorHasIncomingReferral } = await import('./referralService.js')
    const { Prescription } = await import('../models/Prescription.js')
    priorReportsUnlocked = await doctorHasIncomingReferral(doctor._id, patient._id)
    const rep = await listReports(actor, { patient_id: patientId, per_page: 8 })
    reports = (rep.items || []).map((r) => ({
      id: r.id,
      title: r.title,
      status: r.status,
      summary_text: r.summary_text,
      created_at: r.created_at,
      prior_visible_via_referral: r.prior_visible_via_referral,
    }))
    const rxRows = await Prescription.find({ patient_id: patient._id })
      .sort({ created_at: -1 })
      .limit(8)
    prescriptions = rxRows.map((rx) => ({
      id: rx._id.toString(),
      prescription_number: rx.prescription_number,
      status: rx.status,
      created_at: rx.created_at,
    }))
  } catch {
    /* optional modules */
  }

  return {
    doctor: {
      id: doctor._id.toString(),
      doctor_code: doctor.doctor_code,
      full_name: doctor.full_name,
      department: doctor.department,
      specialization: doctor.specialization,
    },
    patient: {
      id: patient._id.toString(),
      patient_code: patient.patient_code,
      full_name: patient.full_name,
      email: patient.email,
      phone: patient.phone,
      date_of_birth: patient.date_of_birth
        ? patient.date_of_birth.toISOString().slice(0, 10)
        : null,
      gender: patient.gender || null,
      address: patient.address || null,
      allergies: patient.allergies,
      medical_history: patient.medical_history,
      blood_group: patient.blood_group,
    },
    appointments: await Promise.all(appts.map((a) => mapAppointment(a, patient, doctor))),
    ai_summary,
    latest_interview: interviewJson,
    recent_interviews: recentInterviewsJson,
    lifestyle_analysis: lifestyleJson,
    specialist_recommendation: recJson,
    reports,
    prescriptions,
    prior_reports_unlocked: priorReportsUnlocked,
    modules: {
      reports: true,
      prescriptions: true,
    },
    disclaimer: DISCLAIMER,
  }
}

export async function regenerateBriefing(actor, { patientId, doctorId } = {}) {
  const workspace = await patientWorkspace(actor, {
    patientId,
    doctorId,
    preferGemini: true,
  })
  return {
    ai_summary: workspace.ai_summary,
    disclaimer: DISCLAIMER,
  }
}

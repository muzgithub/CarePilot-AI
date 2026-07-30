import crypto from 'crypto'
import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { FollowUp } from '../models/FollowUp.js'
import { HealthInterview } from '../models/HealthInterview.js'
import { LifestyleAnalysis } from '../models/LifestyleAnalysis.js'
import { MedicalReport } from '../models/MedicalReport.js'
import { Notification } from '../models/Notification.js'
import { Patient } from '../models/Patient.js'
import { Payment } from '../models/Payment.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'
import { SpecialistRecommendation } from '../models/SpecialistRecommendation.js'
import { canAccessPatient } from './patientService.js'
import { formatDateTime } from './appointmentService.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function clip(text, max) {
  const s = String(text || '')
    .replace(/\s+/g, ' ')
    .trim()
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`
}

function event(type, stage, occurredAt, title, summary, entity, entityId, meta = {}) {
  const when = occurredAt
    ? occurredAt instanceof Date
      ? formatDateTime(occurredAt)
      : String(occurredAt)
    : formatDateTime(new Date())
  return {
    id: `${type}-${entityId}-${crypto.createHash('md5').update(`${when}${title}`).digest('hex').slice(0, 10)}`,
    type,
    stage,
    occurred_at: when,
    title,
    summary,
    entity,
    entity_id: String(entityId),
    meta,
  }
}

function stageSummary(events) {
  const order = [
    'registration',
    'symptoms',
    'lifestyle',
    'navigation',
    'appointment',
    'reports',
    'prescription',
    'pharmacy',
    'payment',
    'follow_up',
    'alerts',
  ]
  const labels = {
    registration: 'Registration',
    symptoms: 'Symptoms',
    lifestyle: 'Lifestyle',
    navigation: 'Department guidance',
    appointment: 'Appointments',
    reports: 'Reports',
    prescription: 'Prescriptions',
    pharmacy: 'Pharmacy',
    payment: 'Payments',
    follow_up: 'Follow-up',
    alerts: 'Alerts',
  }
  const counts = Object.fromEntries(order.map((k) => [k, 0]))
  for (const e of events) {
    const stage = e.stage || 'alerts'
    counts[stage] = (counts[stage] || 0) + 1
  }
  return order.map((key) => ({
    key,
    label: labels[key],
    count: counts[key] || 0,
    reached: (counts[key] || 0) > 0,
  }))
}

export async function journeyForPatient(patientId, actor) {
  if (!mongoose.isValidObjectId(patientId)) throw httpError('Patient not found', 404)
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!['admin', 'navigator', 'doctor', 'patient'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)

  const events = []
  events.push(
    event(
      'patient_registered',
      'registration',
      patient.created_at,
      'Patient registered',
      `${patient.patient_code} — ${patient.full_name}`,
      'patient',
      patient._id,
    ),
  )

  const interviews = await HealthInterview.find({ patient_id: patientId }).sort({ created_at: 1 })
  for (const row of interviews) {
    events.push(
      event(
        'health_interview',
        'symptoms',
        row.created_at,
        'Health interview submitted',
        row.symptoms ? clip(row.symptoms, 160) : 'Symptoms and lifestyle intake captured',
        'health_interview',
        row._id,
        { status: row.status, duration: row.symptom_duration },
      ),
    )
  }

  const lifestyles = await LifestyleAnalysis.find({ patient_id: patientId }).sort({ created_at: 1 })
  for (const row of lifestyles) {
    const score = row.overall_score
    const band = row.overall_band
    events.push(
      event(
        'lifestyle_analysis',
        'lifestyle',
        row.created_at,
        'Lifestyle analysis completed',
        score != null
          ? `Overall score ${score}/100${band ? ` (${band})` : ''}`
          : 'Lifestyle factors reviewed',
        'lifestyle_analysis',
        row._id,
      ),
    )
  }

  const specialists = await SpecialistRecommendation.find({ patient_id: patientId }).sort({
    created_at: 1,
  })
  for (const row of specialists) {
    events.push(
      event(
        'specialist_recommendation',
        'navigation',
        row.created_at,
        'Specialist department recommended',
        `${row.department || 'department'}${row.priority ? ` · priority ${row.priority}` : ''}`,
        'specialist_recommendation',
        row._id,
        { reason: clip(row.reason || '', 140) },
      ),
    )
  }

  const appointments = await Appointment.find({ patient_id: patientId }).sort({ scheduled_at: 1 })
  for (const row of appointments) {
    const doctor = await Doctor.findById(row.doctor_id)
    events.push(
      event(
        'appointment',
        'appointment',
        row.scheduled_at || row.created_at,
        `Appointment ${row.status}`,
        `${row.appointment_number} with ${doctor?.full_name || 'doctor'}`,
        'appointment',
        row._id,
        { status: row.status, fee: row.fee },
      ),
    )
  }

  const reports = await MedicalReport.find({ patient_id: patientId }).sort({ created_at: 1 })
  for (const row of reports) {
    events.push(
      event(
        'medical_report',
        'reports',
        row.created_at,
        'Medical report uploaded',
        row.title,
        'medical_report',
        row._id,
        { status: row.status },
      ),
    )
  }

  const prescriptions = await Prescription.find({ patient_id: patientId }).sort({ created_at: 1 })
  for (const row of prescriptions) {
    events.push(
      event(
        'prescription',
        'prescription',
        row.issued_at || row.created_at,
        `Prescription ${row.status}`,
        `${row.prescription_number} · ${(row.items || []).length} item(s)`,
        'prescription',
        row._id,
        { status: row.status },
      ),
    )
  }

  const orders = await PharmacyOrder.find({ patient_id: patientId }).sort({ created_at: 1 })
  for (const row of orders) {
    events.push(
      event(
        'pharmacy_order',
        'pharmacy',
        row.fulfilled_at || row.created_at,
        `Pharmacy order ${row.status}`,
        `${row.order_number} · ₹${Number(row.total_amount || 0).toFixed(2)}`,
        'pharmacy_order',
        row._id,
        { status: row.status },
      ),
    )
  }

  const payments = await Payment.find({ patient_id: patientId }).sort({ created_at: 1 })
  for (const row of payments) {
    events.push(
      event(
        'payment',
        'payment',
        row.paid_at || row.created_at,
        `Payment ${row.status}`,
        `${row.payment_number} · ₹${Number(row.amount || 0).toFixed(2)} (${row.method})`,
        'payment',
        row._id,
        { status: row.status },
      ),
    )
  }

  const followUps = await FollowUp.find({ patient_id: patientId }).sort({ due_at: 1 })
  for (const row of followUps) {
    events.push(
      event(
        'follow_up',
        'follow_up',
        row.due_at || row.created_at,
        row.title,
        row.message ? clip(row.message, 140) : row.type,
        'follow_up',
        row._id,
        { status: row.status, type: row.type },
      ),
    )
  }

  if (patient.user_id) {
    const notes = await Notification.find({ user_id: patient.user_id })
      .sort({ created_at: 1 })
      .limit(40)
    for (const row of notes) {
      events.push(
        event(
          'notification',
          'alerts',
          row.created_at,
          row.title,
          clip(row.body, 140),
          'notification',
          row._id,
          { channel: row.channel, priority: row.priority },
        ),
      )
    }
  }

  events.sort((a, b) => {
    const cmp = String(a.occurred_at).localeCompare(String(b.occurred_at))
    return cmp !== 0 ? cmp : String(a.id).localeCompare(String(b.id))
  })

  return {
    patient: {
      id: patient._id.toString(),
      patient_code: patient.patient_code,
      full_name: patient.full_name,
      email: patient.email || null,
      user_id: patient.user_id ? patient.user_id.toString() : null,
    },
    event_count: events.length,
    stages: stageSummary(events),
    events,
    disclaimer: DISCLAIMER,
  }
}

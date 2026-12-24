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
  if (!['admin', 'navigator', 'doctor', 'patient', 'medical'].includes(actor.role)) {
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

  const [
    interviews,
    lifestyles,
    specialists,
    appointments,
    reports,
    prescriptions,
    orders,
    payments,
    followUps,
    notes,
  ] = await Promise.all([
    HealthInterview.find({ patient_id: patientId }).sort({ created_at: 1 }).lean(),
    LifestyleAnalysis.find({ patient_id: patientId }).sort({ created_at: 1 }).lean(),
    SpecialistRecommendation.find({ patient_id: patientId }).sort({ created_at: 1 }).lean(),
    Appointment.find({ patient_id: patientId }).sort({ scheduled_at: 1 }).lean(),
    MedicalReport.find({ patient_id: patientId }).sort({ created_at: 1 }).lean(),
    Prescription.find({ patient_id: patientId }).sort({ created_at: 1 }).lean(),
    PharmacyOrder.find({ patient_id: patientId }).sort({ created_at: 1 }).lean(),
    Payment.find({ patient_id: patientId }).sort({ created_at: 1 }).lean(),
    FollowUp.find({ patient_id: patientId }).sort({ due_at: 1 }).lean(),
    patient.user_id
      ? Notification.find({ user_id: patient.user_id }).sort({ created_at: 1 }).limit(40).lean()
      : Promise.resolve([]),
  ])

  const doctorIds = [...new Set(appointments.map((row) => String(row.doctor_id)))]
  const doctors = doctorIds.length
    ? await Doctor.find({ _id: { $in: doctorIds } }).select('full_name').lean()
    : []
  const doctorMap = new Map(doctors.map((doctor) => [doctor._id.toString(), doctor]))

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

  for (const row of appointments) {
    const doctor = doctorMap.get(String(row.doctor_id))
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

  if (notes.length) {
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
    care_progress: await careProgressForPatient(patient._id),
    disclaimer: DISCLAIMER,
  }
}

/** Compact clinic-loop progress: Booked → Visit → Rx → Paid */
export async function careProgressForPatient(patientId) {
  const pid = patientId
  const [booked, completed, issued, dispensed, paidDoctor, paidMedicine] = await Promise.all([
    Appointment.exists({ patient_id: pid, status: { $in: ['scheduled', 'completed'] } }),
    Appointment.exists({ patient_id: pid, status: 'completed' }),
    Prescription.exists({ patient_id: pid, status: { $in: ['issued', 'dispensed', 'completed'] } }),
    PharmacyOrder.exists({
      patient_id: pid,
      status: { $in: ['fulfilled', 'completed', 'dispensed'] },
    }),
    Payment.exists({
      patient_id: pid,
      status: 'paid',
      $or: [{ bill_type: 'doctor_fee' }, { appointment_id: { $ne: null } }],
    }),
    Payment.exists({
      patient_id: pid,
      status: 'paid',
      $or: [{ bill_type: 'medicine_fee' }, { pharmacy_order_id: { $ne: null } }],
    }),
  ])

  const steps = [
    { key: 'booked', label: 'Booked', done: Boolean(booked) },
    { key: 'visit', label: 'Visit', done: Boolean(completed) },
    { key: 'rx', label: 'Rx', done: Boolean(issued || dispensed) },
    {
      key: 'paid',
      label: 'Paid',
      done: Boolean(paidDoctor || paidMedicine),
      detail: {
        doctor_fee_paid: Boolean(paidDoctor),
        medicine_fee_paid: Boolean(paidMedicine),
      },
    },
  ]
  const doneCount = steps.filter((s) => s.done).length
  let current = steps.findIndex((s) => !s.done)
  if (current < 0) current = steps.length - 1
  return {
    steps,
    percent: Math.round((doneCount / steps.length) * 100),
    current_key: steps[current].key,
    label: 'Booked → Visit → Rx → Paid',
  }
}

/** Full visit-based care packet for PDF download (patient / doctor / admin). */
export async function careReportForPatient(patientId, actor) {
  if (!mongoose.isValidObjectId(patientId)) {
    throw httpError('Validation failed', 422, { patient_id: 'Invalid patient.' })
  }
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)

  const [interviews, appointments, prescriptions, orders, payments, reports, progress] =
    await Promise.all([
      HealthInterview.find({ patient_id: patientId }).sort({ created_at: -1 }).limit(20),
      Appointment.find({ patient_id: patientId }).sort({ scheduled_at: -1 }).limit(30),
      Prescription.find({ patient_id: patientId }).sort({ created_at: -1 }).limit(20),
      PharmacyOrder.find({ patient_id: patientId }).sort({ created_at: -1 }).limit(20),
      Payment.find({ patient_id: patientId }).sort({ created_at: -1 }).limit(30),
      MedicalReport.find({ patient_id: patientId }).sort({ created_at: -1 }).limit(15),
      careProgressForPatient(patientId),
    ])

  const doctorIds = [...new Set(appointments.map((a) => String(a.doctor_id)))]
  const doctors = await Doctor.find({ _id: { $in: doctorIds } })
  const dMap = Object.fromEntries(doctors.map((d) => [d._id.toString(), d]))

  const visitMaps = appointments.map((a) => ({
    id: a._id.toString(),
    appointment_number: a.appointment_number,
    scheduled_at: formatDateTime(a.scheduled_at),
    scheduled_at_raw: a.scheduled_at,
    status: a.status,
    doctor_name: dMap[String(a.doctor_id)]?.full_name || null,
    discussion_summary: a.discussion_summary || null,
    health_interview_id: a.health_interview_id ? a.health_interview_id.toString() : null,
    suggested_revisit_on: a.suggested_revisit_on
      ? String(a.suggested_revisit_on).slice(0, 10)
      : null,
  }))

  const medMaps = prescriptions.map((p) => ({
    id: p._id.toString(),
    prescription_number: p.prescription_number,
    status: p.status,
    source: p.source || 'structured',
    created_at: formatDateTime(p.created_at),
    created_at_raw: p.created_at,
    notes: p.notes,
    extracted_text: p.extracted_text || null,
    items: (p.items || []).map((it) => ({
      medicine_name: it.medicine_name,
      dosage: it.dosage,
      frequency: it.frequency,
      duration: it.duration,
      quantity: it.quantity,
      instructions: it.instructions,
    })),
  }))

  const symptomRows = interviews.map((h) => ({
    id: h._id.toString(),
    created_at: formatDateTime(h.created_at),
    created_at_raw: h.created_at,
    chief_complaint: h.symptoms || null,
    symptoms_text: h.symptoms || null,
    duration: h.symptom_duration || null,
    severity: h.stress_level || null,
    allergies: h.allergies || null,
  }))

  /** Group visits + medicines under each symptom episode. */
  const by_symptoms = symptomRows.map((sym, idx) => {
    const start = new Date(sym.created_at_raw).getTime()
    const next = symptomRows[idx - 1] // interviews sorted desc, so previous index is newer
    const end = next ? new Date(next.created_at_raw).getTime() : Date.now() + 86400000

    const linkedVisits = visitMaps.filter((v) => {
      if (v.health_interview_id && v.health_interview_id === sym.id) return true
      const t = new Date(v.scheduled_at_raw).getTime()
      return t >= start - 86400000 && t <= end + 7 * 86400000
    })

    const visitTimes = linkedVisits.map((v) => new Date(v.scheduled_at_raw).getTime())
    const windowStart = visitTimes.length ? Math.min(start, ...visitTimes) : start
    const windowEnd = visitTimes.length ? Math.max(end, ...visitTimes) + 14 * 86400000 : end + 14 * 86400000

    const linkedMeds = medMaps.filter((m) => {
      const t = new Date(m.created_at_raw).getTime()
      return t >= windowStart - 86400000 && t <= windowEnd
    })

    return {
      symptom: {
        id: sym.id,
        created_at: sym.created_at,
        symptoms_text: sym.symptoms_text,
        duration: sym.duration,
        allergies: sym.allergies,
      },
      visits: linkedVisits.map(({ scheduled_at_raw, ...rest }) => rest),
      medicines: linkedMeds.map(({ created_at_raw, ...rest }) => rest),
    }
  })

  // Orphan visits/meds not linked to any symptom group
  const linkedVisitIds = new Set(by_symptoms.flatMap((g) => g.visits.map((v) => v.id)))
  const linkedMedIds = new Set(by_symptoms.flatMap((g) => g.medicines.map((m) => m.id)))
  const ungrouped = {
    visits: visitMaps
      .filter((v) => !linkedVisitIds.has(v.id))
      .map(({ scheduled_at_raw, ...rest }) => rest),
    medicines: medMaps
      .filter((m) => !linkedMedIds.has(m.id))
      .map(({ created_at_raw, ...rest }) => rest),
  }

  return {
    generated_at: new Date().toISOString(),
    patient: {
      id: patient._id.toString(),
      patient_code: patient.patient_code,
      full_name: patient.full_name,
      phone: patient.phone || null,
      email: patient.email || null,
    },
    care_progress: progress,
    by_symptoms,
    ungrouped,
    symptoms: symptomRows.map(({ created_at_raw, ...rest }) => rest),
    visits: visitMaps.map(({ scheduled_at_raw, ...rest }) => rest),
    medicines: medMaps.map(({ created_at_raw, ...rest }) => rest),
    pharmacy_orders: orders.map((o) => ({
      id: o._id.toString(),
      order_number: o.order_number || o._id.toString(),
      status: o.status,
      created_at: formatDateTime(o.created_at),
    })),
    payments: payments.map((pay) => ({
      id: pay._id.toString(),
      payment_number: pay.payment_number,
      amount: pay.amount,
      status: pay.status,
      bill_type: pay.bill_type || pay.fee_type || null,
      paid_at: pay.paid_at ? formatDateTime(pay.paid_at) : null,
    })),
    lab_reports: reports.map((r) => ({
      id: r._id.toString(),
      title: r.title,
      status: r.status,
      summary_text: r.summary_text,
      created_at: formatDateTime(r.created_at),
    })),
    disclaimer: DISCLAIMER,
  }
}

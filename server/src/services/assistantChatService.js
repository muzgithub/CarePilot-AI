import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Assignment } from '../models/Assignment.js'
import { Doctor } from '../models/Doctor.js'
import { HealthInterview } from '../models/HealthInterview.js'
import { Patient } from '../models/Patient.js'
import { Payment } from '../models/Payment.js'
import { PharmacyMedicine } from '../models/PharmacyMedicine.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'
import { generateAssistantReply, isGeminiConfigured, isGroqConfigured, isLlmConfigured } from '../utils/gemini.js'
import { doctorAccessiblePatientIds } from './patientService.js'
import { cacheGet, cacheSet } from '../utils/memoryCache.js'

const PATIENT_FIELDS = 'patient_code full_name email phone'
const DOCTOR_FIELDS = 'doctor_code full_name department specialization email'
const RX_FIELDS = 'prescription_number status patient_id doctor_id items created_at'
const IV_FIELDS = 'patient_id symptoms symptom_duration status created_at'
const APPT_FIELDS = 'appointment_number status scheduled_at patient_id doctor_id'

function money(value) {
  return Math.round(Number(value || 0) * 100) / 100
}

function idOf(value) {
  return value ? String(value) : ''
}

async function mapByIds(Model, ids, fields) {
  const unique = [...new Set(ids.filter(Boolean).map(String))]
  if (!unique.length) return new Map()
  const rows = await Model.find({ _id: { $in: unique } }).select(fields).lean()
  return new Map(rows.map((row) => [idOf(row._id), row]))
}

async function paymentLinks(rows, { withPatients = false } = {}) {
  const [appointments, orders, patients] = await Promise.all([
    mapByIds(Appointment, rows.map((r) => r.appointment_id), 'appointment_number'),
    mapByIds(PharmacyOrder, rows.map((r) => r.pharmacy_order_id), 'order_number prescription_id'),
    withPatients ? mapByIds(Patient, rows.map((r) => r.patient_id), PATIENT_FIELDS) : new Map(),
  ])
  const prescriptions = await mapByIds(
    Prescription,
    [...orders.values()].map((o) => o.prescription_id),
    'prescription_number',
  )
  return (row) => {
    const order = orders.get(idOf(row.pharmacy_order_id)) || null
    return {
      appointment: appointments.get(idOf(row.appointment_id)) || null,
      order,
      prescription: order?.prescription_id ? prescriptions.get(idOf(order.prescription_id)) || null : null,
      patient: patients.get(idOf(row.patient_id)) || null,
    }
  }
}

async function activeAssignment(patientId) {
  const assign = await Assignment.findOne({ patient_id: patientId, status: 'active' })
    .sort({ created_at: -1 })
    .select('doctor_id status')
    .lean()
  const doctor = assign ? await Doctor.findById(assign.doctor_id).select(DOCTOR_FIELDS).lean() : null
  return { assign, doctor }
}

function httpError(message, status, errors) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function clip(text, max = 240) {
  const s = String(text || '').trim()
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`
}

/** Normalize common typos so intent matching works (patent→patient, payemnt→payment). */
function normalizeQuery(q) {
  return String(q || '')
    .toLowerCase()
    .replace(/payemnts?/g, 'payment')
    .replace(/\bpayments?\b/g, 'payment')
    .replace(/\bpatent\b/g, 'patient')
    .replace(/\bpatients?\b/g, 'patient')
    .replace(/\bprescri?ptions?\b/g, 'prescription')
    .replace(/\bsympt?oms?\b/g, 'symptom')
    .replace(/\binteviews?\b/g, 'interview')
    .replace(/\binventry\b/g, 'inventory')
}

function wants(q, words) {
  const t = normalizeQuery(q)
  return words.some((w) => t.includes(String(w).toLowerCase()))
}

function asksPaymentList(q) {
  const t = normalizeQuery(q)
  return (
    wants(t, ['payment', 'bill', 'payable', 'balance', 'outstanding', 'due']) ||
    (t.includes('pending') && wants(t, ['pay', 'list', 'patient', 'prescription', 'rx', 'how many', 'my side', 'from my']))
  )
}

function asksSymptomList(q) {
  return wants(q, ['symptom', 'interview', 'health form', 'intake'])
}

function asksDoctorList(q) {
  return wants(q, ['doctor', 'doctors', 'physician', 'specialist', 'department'])
}

function asksAssignment(q) {
  return wants(q, ['assign', 'assigned', 'which doctor', 'my doctor', 'their doctor'])
}

function patientCodeInMessage(q) {
  return String(q || '').match(/\b((?:PAT|CP)-\d+)\b/i)?.[1] || null
}

async function resolveActorPatient(actor) {
  if (actor.role !== 'patient') return null
  return Patient.findOne({ user_id: actor._id }).select(PATIENT_FIELDS).lean()
}

async function resolveActorDoctor(actor) {
  if (actor.role !== 'doctor') return null
  return Doctor.findOne({ user_id: actor._id }).select(DOCTOR_FIELDS).lean()
}

async function findPatientsByQuery(query, allowedIds = null) {
  const q = String(query || '').trim()
  if (!q) return []
  const filter = { is_active: true }
  if (allowedIds) {
    if (!allowedIds.length) return []
    filter._id = { $in: allowedIds }
  }

  const codeMatch = q.match(/\b((?:PAT|CP)-\d+)\b/i)
  if (codeMatch) {
    const row = await Patient.findOne({
      ...filter,
      patient_code: new RegExp(`^${codeMatch[1]}$`, 'i'),
    }).select(PATIENT_FIELDS).lean()
    return row ? [row] : []
  }

  if (mongoose.isValidObjectId(q)) {
    const row = await Patient.findOne({ ...filter, _id: q }).select(PATIENT_FIELDS).lean()
    return row ? [row] : []
  }

  // Extract possible name tokens after "patient" / "for"
  const nameHint =
    q.match(/(?:patient|for|about)\s+([a-z][a-z\s.'-]{1,40})/i)?.[1]?.trim() ||
    q.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)?)\b/)?.[1] ||
    null

  const search = nameHint || q.slice(0, 60)
  const rows = await Patient.find({
    ...filter,
    $or: [
      { full_name: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      { patient_code: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
      { email: new RegExp(search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i') },
    ],
  }).select(PATIENT_FIELDS).limit(5).lean()
  return rows
}

async function loadDoctorsList(limit = 40) {
  const rows = await Doctor.find({ is_active: true }).select(DOCTOR_FIELDS).sort({ full_name: 1 }).limit(limit).lean()
  return rows.map((d) => ({
    doctor_code: d.doctor_code,
    full_name: d.full_name,
    department: d.department,
    specialization: d.specialization || null,
    email: d.email || null,
  }))
}

async function loadPatientsDirectory(limit = 40) {
  const rows = await Patient.find({ is_active: true }).select(PATIENT_FIELDS).sort({ full_name: 1 }).limit(limit).lean()
  if (!rows.length) return []
  const assignments = await Assignment.find({
    patient_id: { $in: rows.map((p) => p._id) },
    status: 'active',
  })
    .select('patient_id doctor_id status')
    .sort({ created_at: -1 })
    .lean()
  const assignByPatient = new Map()
  for (const a of assignments) {
    const key = idOf(a.patient_id)
    if (!assignByPatient.has(key)) assignByPatient.set(key, a)
  }
  const doctors = await mapByIds(Doctor, [...assignByPatient.values()].map((a) => a.doctor_id), DOCTOR_FIELDS)
  return rows.map((p) => {
    const assign = assignByPatient.get(idOf(p._id)) || null
    const doc = assign ? doctors.get(idOf(assign.doctor_id)) || null : null
    return {
      patient_code: p.patient_code,
      full_name: p.full_name,
      email: p.email,
      phone: p.phone,
      assigned_doctor_name: doc?.full_name || null,
      assigned_doctor_code: doc?.doctor_code || null,
      assigned_department: doc?.department || null,
      assignment_status: assign?.status || 'unassigned',
    }
  })
}

async function enrichPatientBundle(p) {
  const [{ doctor: doc }, rx, iv, appts, pendingPays] = await Promise.all([
    activeAssignment(p._id),
    Prescription.find({ patient_id: p._id }).select(RX_FIELDS).sort({ created_at: -1 }).limit(5).lean(),
    HealthInterview.find({ patient_id: p._id }).select(IV_FIELDS).sort({ created_at: -1 }).limit(5).lean(),
    Appointment.find({ patient_id: p._id }).select(APPT_FIELDS).sort({ scheduled_at: -1 }).limit(5).lean(),
    Payment.find({ patient_id: p._id, status: 'pending' }).sort({ created_at: -1 }).limit(10).lean(),
  ])
  const [links, doctors] = await Promise.all([
    paymentLinks(pendingPays),
    mapByIds(Doctor, [...rx, ...appts].map((r) => r.doctor_id), DOCTOR_FIELDS),
  ])
  const payments = pendingPays.map((row) => {
    const { prescription, appointment } = links(row)
    return {
      payment_number: row.payment_number,
      amount: money(row.amount),
      status: row.status,
      notes: row.notes,
      prescription_number: prescription?.prescription_number || null,
      appointment_number: appointment?.appointment_number || null,
    }
  })
  return {
    id: p._id.toString(),
    patient_code: p.patient_code,
    full_name: p.full_name,
    email: p.email,
    phone: p.phone,
    assigned_doctor: doc
      ? {
          name: doc.full_name,
          doctor_code: doc.doctor_code,
          department: doc.department,
        }
      : null,
    recent_symptoms: iv.map((i) => ({
      id: i._id.toString(),
      symptoms: clip(i.symptoms, 140),
      duration: i.symptom_duration,
      status: i.status,
    })),
    recent_prescriptions: rx.map((r) => mapRx(r, p, doctors.get(idOf(r.doctor_id)) || null)),
    recent_appointments: appts.map((a) => ({
      appointment_number: a.appointment_number,
      status: a.status,
      scheduled_at: a.scheduled_at,
      doctor_name: doctors.get(idOf(a.doctor_id))?.full_name || null,
    })),
    pending_payments: payments,
    pending_payments_total: Math.round(payments.reduce((s, x) => s + x.amount, 0) * 100) / 100,
  }
}

async function loadPaymentsForPatient(patientId, { status = null, limit = 20 } = {}) {
  const filter = { patient_id: patientId }
  if (status) filter.status = status
  const rows = await Payment.find(filter).sort({ created_at: -1 }).limit(limit).lean()
  const links = await paymentLinks(rows)
  const items = rows.map((row) => {
    const { appointment, order, prescription } = links(row)
    return {
      payment_number: row.payment_number,
      status: row.status,
      amount: Math.round(Number(row.amount || 0) * 100) / 100,
      method: row.method,
      notes: row.notes,
      appointment_number: appointment?.appointment_number || null,
      pharmacy_order_number: order?.order_number || null,
      prescription_number: prescription?.prescription_number || null,
      paid_at: row.paid_at,
      created_at: row.created_at,
    }
  })
  const pending = items.filter((p) => p.status === 'pending')
  return {
    count: items.length,
    pending_count: pending.length,
    pending_total: Math.round(pending.reduce((s, p) => s + p.amount, 0) * 100) / 100,
    payments: items,
  }
}

async function findPrescriptionsByQuery(query, patientFilter = null) {
  const q = String(query || '')
  const filter = {}
  if (patientFilter) filter.patient_id = patientFilter

  const rxMatch = q.match(/\b(RX-[\w-]+)\b/i)
  if (rxMatch) {
    const row = await Prescription.findOne({ ...filter, prescription_number: new RegExp(`^${rxMatch[1]}$`, 'i') })
      .select(RX_FIELDS)
      .lean()
    return row ? [row] : []
  }

  if (mongoose.isValidObjectId(q.trim())) {
    const row = await Prescription.findOne({ ...filter, _id: q.trim() }).select(RX_FIELDS).lean()
    return row ? [row] : []
  }

  return Prescription.find(filter).select(RX_FIELDS).sort({ created_at: -1 }).limit(8).lean()
}

function mapRx(row, patient = null, doctor = null) {
  return {
    id: row._id.toString(),
    prescription_number: row.prescription_number,
    status: row.status,
    patient_id: row.patient_id?.toString(),
    patient_name: patient?.full_name || null,
    patient_code: patient?.patient_code || null,
    doctor_id: row.doctor_id?.toString(),
    doctor_name: doctor?.full_name || null,
    items: (row.items || []).map((i) => ({
      medicine_name: i.medicine_name,
      dosage: i.dosage,
      frequency: i.frequency,
      duration: i.duration,
      quantity: i.quantity,
    })),
    created_at: row.created_at,
  }
}

async function hydratePrescriptions(rows) {
  if (!rows.length) return []
  const [patients, doctors] = await Promise.all([
    mapByIds(Patient, rows.map((r) => r.patient_id), PATIENT_FIELDS),
    mapByIds(Doctor, rows.map((r) => r.doctor_id), DOCTOR_FIELDS),
  ])
  return rows.map((row) =>
    mapRx(row, patients.get(idOf(row.patient_id)) || null, doctors.get(idOf(row.doctor_id)) || null),
  )
}

async function loadMedicinesContext(query) {
  const q = String(query || '').toLowerCase()
  const filter = { is_active: true }
  const nameHint = q.match(/(?:medicine|drug|stock|of)\s+([a-z0-9][\w\s-]{1,40})/i)?.[1]
  if (nameHint && !wants(nameHint, ['list', 'all', 'available', 'quantity', 'low'])) {
    filter.name = new RegExp(nameHint.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i')
  }
  const rows = await PharmacyMedicine.find(filter)
    .select('sku name strength form stock_qty reorder_level unit_price')
    .sort({ name: 1 })
    .limit(30)
    .lean()
  return {
    count: rows.length,
    low_stock: rows.filter((m) => Number(m.stock_qty) <= Number(m.reorder_level)).map((m) => ({
      sku: m.sku,
      name: m.name,
      stock_qty: m.stock_qty,
      reorder_level: m.reorder_level,
    })),
    medicines: rows.map((m) => ({
      sku: m.sku,
      name: m.name,
      strength: m.strength,
      form: m.form,
      stock_qty: m.stock_qty,
      reorder_level: m.reorder_level,
      unit_price: m.unit_price,
      is_low_stock: Number(m.stock_qty) <= Number(m.reorder_level),
    })),
  }
}

async function loadPendingPaymentsContext({ prescriptionLinkedOnly = false, limit = 20 } = {}) {
  const rows = await Payment.find({ status: 'pending' }).sort({ created_at: -1 }).limit(limit).lean()
  const links = await paymentLinks(rows, { withPatients: true })
  const items = []
  for (const row of rows) {
    const { patient, appointment, order, prescription } = links(row)
    const item = {
      payment_number: row.payment_number,
      status: row.status,
      amount: Math.round(Number(row.amount || 0) * 100) / 100,
      method: row.method,
      notes: row.notes,
      patient_name: patient?.full_name || null,
      patient_code: patient?.patient_code || null,
      appointment_number: appointment?.appointment_number || null,
      pharmacy_order_number: order?.order_number || null,
      prescription_number: prescription?.prescription_number || null,
      kind: prescription
        ? 'prescription_medicine'
        : appointment
          ? 'visit_fee'
          : order
            ? 'pharmacy_order'
            : 'other',
      created_at: row.created_at,
    }
    if (prescriptionLinkedOnly && !item.prescription_number) continue
    items.push(item)
  }
  const total_amount = Math.round(items.reduce((s, p) => s + Number(p.amount || 0), 0) * 100) / 100
  return {
    count: items.length,
    total_amount,
    currency: 'INR',
    pending_payments: items,
  }
}

async function loadRecentSymptomForms(limit = 10) {
  const rows = await HealthInterview.find().select(IV_FIELDS).sort({ created_at: -1 }).limit(limit).lean()
  const patients = await mapByIds(Patient, rows.map((r) => r.patient_id), PATIENT_FIELDS)
  return rows.map((row) => {
    const p = patients.get(idOf(row.patient_id))
    return {
      id: row._id.toString(),
      patient_name: p?.full_name || null,
      patient_code: p?.patient_code || null,
      symptoms: clip(row.symptoms, 160),
      symptom_duration: row.symptom_duration,
      status: row.status,
      lifestyle: row.lifestyle || null,
      created_at: row.created_at,
    }
  })
}

let adminSnapshotInflight = null

async function loadAdminSnapshot() {
  const cached = cacheGet('assistant:admin-snapshot')
  if (cached) return cached
  if (adminSnapshotInflight) return adminSnapshotInflight

  adminSnapshotInflight = (async () => {
    const [patients, doctorsCount, interviews, prescriptions, appointments, paymentsPending, doctors, patientsDirectory] =
      await Promise.all([
        Patient.countDocuments({ is_active: true }),
        Doctor.countDocuments({ is_active: true }),
        HealthInterview.countDocuments(),
        Prescription.countDocuments(),
        Appointment.countDocuments({ status: 'scheduled' }),
        Payment.countDocuments({ status: 'pending' }),
        loadDoctorsList(40),
        loadPatientsDirectory(40),
      ])
    return cacheSet(
      'assistant:admin-snapshot',
      {
        summary: {
          active_patients: patients,
          active_doctors: doctorsCount,
          health_interviews: interviews,
          prescriptions,
          scheduled_appointments: appointments,
          pending_payments: paymentsPending,
        },
        doctors,
        patients_directory: patientsDirectory,
      },
      15000,
    )
  })().finally(() => {
    adminSnapshotInflight = null
  })
  return adminSnapshotInflight
}

async function loadRecentAppointments(limit = 12) {
  const rows = await Appointment.find().select(APPT_FIELDS).sort({ scheduled_at: -1 }).limit(limit).lean()
  const [patients, doctors] = await Promise.all([
    mapByIds(Patient, rows.map((a) => a.patient_id), PATIENT_FIELDS),
    mapByIds(Doctor, rows.map((a) => a.doctor_id), DOCTOR_FIELDS),
  ])
  return rows.map((a) => {
    const p = patients.get(idOf(a.patient_id))
    const d = doctors.get(idOf(a.doctor_id))
    return {
      appointment_number: a.appointment_number,
      status: a.status,
      scheduled_at: a.scheduled_at,
      patient: p?.full_name,
      patient_code: p?.patient_code,
      doctor: d?.full_name,
    }
  })
}

function mentionsName(message, name) {
  const text = String(message || '').toLowerCase()
  const full = String(name || '').toLowerCase().replace(/^dr\.?\s+/, '').trim()
  if (full.length < 3) return false
  if (text.includes(full)) return true
  return full.split(/\s+/).some((part) => part.length >= 4 && new RegExp(`\\b${part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`).test(text))
}

async function buildAdminContext(message) {
  const code = patientCodeInMessage(message)
  const patientFocused =
    Boolean(code) ||
    asksAssignment(message) ||
    wants(message, ['patient', 'cp-', 'pat-', 'symptom', 'interview', 'who is'])
  const wantsSymptoms = asksSymptomList(message) || wants(message, ['list recent', 'recent symptom', 'interview'])
  const wantsRx =
    wants(message, ['prescription', 'prescribe', 'rx-', 'rx ']) || /\brx-\d+/i.test(message)
  const paymentFocus = asksPaymentList(message)
  const prescriptionPaymentFocus =
    paymentFocus && wants(message, ['prescription', 'rx', 'medicine', 'pharmacy'])
  const wantsPayments = paymentFocus || wants(message, ['how many', 'overview', 'snapshot', 'summary', 'clinic'])
  const wantsStock = wants(message, ['stock', 'medicine', 'inventory', 'available', 'quantity', 'sku', 'drug'])
  const wantsVisits = wants(message, ['appointment', 'visit', 'schedule', 'slot'])

  const [snapshot, symptoms, matched, prescriptions, payments, pharmacy, appointments] = await Promise.all([
    loadAdminSnapshot(),
    wantsSymptoms ? loadRecentSymptomForms(12) : null,
    patientFocused
      ? findPatientsByQuery(message).then((rows) => Promise.all(rows.map(enrichPatientBundle)))
      : null,
    wantsRx && !prescriptionPaymentFocus ? findPrescriptionsByQuery(message).then(hydratePrescriptions) : null,
    wantsPayments
      ? loadPendingPaymentsContext({ prescriptionLinkedOnly: prescriptionPaymentFocus, limit: 25 })
      : null,
    wantsStock ? loadMedicinesContext(message) : null,
    wantsVisits ? loadRecentAppointments(12) : null,
  ])

  // Focused sections go first so they survive prompt truncation.
  const ctx = { role_scope: 'admin_full_access', summary: snapshot.summary }
  if (matched?.length) ctx.matched_patients = matched
  else if (code) {
    ctx.matched_patients = []
    ctx.note = `No patient found for code ${code}.`
  }
  if (prescriptions) ctx.prescriptions = prescriptions
  if (payments) ctx.payments = payments
  if (pharmacy) ctx.pharmacy = pharmacy
  if (appointments) ctx.appointments = appointments
  if (symptoms) ctx.recent_symptom_forms = symptoms

  const focused = Boolean(prescriptions || payments || pharmacy || appointments || symptoms || matched?.length)
  const namedDoctor = snapshot.doctors.some((d) => mentionsName(message, d.full_name))
  const namedPatient = snapshot.patients_directory.some((p) => mentionsName(message, p.full_name))
  const peopleQuestion = patientFocused || asksDoctorList(message) || namedDoctor || namedPatient

  if (!focused || peopleQuestion) {
    ctx.doctors = snapshot.doctors
    ctx.patients_directory = snapshot.patients_directory
  }

  return ctx
}

async function buildDoctorContext(actor, message) {
  const wantsStock = wants(message, ['stock', 'medicine', 'inventory', 'available', 'quantity', 'sku', 'drug'])
  const [doctor, allowedIds, pharmacy] = await Promise.all([
    resolveActorDoctor(actor),
    doctorAccessiblePatientIds(actor._id),
    wantsStock ? loadMedicinesContext(message) : null,
  ])
  if (!doctor) {
    return { role_scope: 'doctor', error: 'No doctor profile linked to this login.' }
  }

  const [patients, matched] = await Promise.all([
    Patient.find({ _id: { $in: allowedIds } }).select(PATIENT_FIELDS).limit(40).lean(),
    findPatientsByQuery(message, allowedIds),
  ])
  const ctx = {
    role_scope: 'doctor_assigned_patients_only',
    doctor: {
      id: doctor._id.toString(),
      name: doctor.full_name,
      department: doctor.department,
      doctor_code: doctor.doctor_code,
    },
    assigned_patients: patients.map((p) => ({
      id: p._id.toString(),
      patient_code: p.patient_code,
      full_name: p.full_name,
    })),
  }

  const focus = matched.length ? matched : patients.slice(0, 3)
  const codeProbe = message.match(/\b(PAT-\d+|CP-\d+)\b/i)?.[1]
  const probeOutside = matched.length === 0 && !codeProbe && wants(message, ['patient', 'for', 'about'])
  const [details, outside] = await Promise.all([
    Promise.all(
      focus.map(async (p) => {
        const [ivs, rxs, appts] = await Promise.all([
          HealthInterview.find({ patient_id: p._id }).select(IV_FIELDS).sort({ created_at: -1 }).limit(3).lean(),
          Prescription.find({ patient_id: p._id, doctor_id: doctor._id }).select(RX_FIELDS).sort({ created_at: -1 }).limit(5).lean(),
          Appointment.find({ patient_id: p._id, doctor_id: doctor._id }).select(APPT_FIELDS).sort({ scheduled_at: -1 }).limit(5).lean(),
        ])
        return {
          patient_code: p.patient_code,
          full_name: p.full_name,
          symptoms: ivs.map((i) => ({
            symptoms: clip(i.symptoms, 140),
            duration: i.symptom_duration,
            status: i.status,
          })),
          prescriptions: rxs.map((r) => mapRx(r, p, doctor)),
          appointments: appts.map((a) => ({
            appointment_number: a.appointment_number,
            status: a.status,
            scheduled_at: a.scheduled_at,
          })),
        }
      }),
    ),
    probeOutside ? findPatientsByQuery(message, null) : [],
  ])
  ctx.patient_details = details

  // Reject explicit other-patient probes (code or name not in assigned set)
  if (matched.length === 0) {
    if (codeProbe) {
      ctx.access_denied =
        'That patient is not assigned to you. You can only view your assigned patients.'
    } else if (probeOutside) {
      const outsideOnly = outside.filter(
        (p) => !allowedIds.some((id) => String(id) === String(p._id)),
      )
      if (outsideOnly.length && !patients.some((p) => outside.some((o) => String(o._id) === String(p._id)))) {
        ctx.access_denied =
          'That patient is not assigned to you. You can only view your assigned patients.'
      }
    }
  }

  if (pharmacy) ctx.pharmacy = pharmacy

  return ctx
}

async function buildPatientContext(actor, message) {
  const patient = await resolveActorPatient(actor)
  if (!patient) {
    return { role_scope: 'patient', error: 'No patient profile linked to this login.' }
  }

  // Hard deny other patient codes in the question (PAT- / CP-)
  const otherCode = patientCodeInMessage(message)
  if (otherCode && otherCode.toUpperCase() !== String(patient.patient_code).toUpperCase()) {
    return {
      role_scope: 'patient_self_only',
      access_denied: `You can only ask about your own care records (${patient.patient_code}), not other patients.`,
    }
  }

  const loadRxs = async () => {
    const rxFilter = { patient_id: patient._id }
    // "prescription from doctor X"
    const doctorHint = message.match(/(?:from|by|with)\s+(?:dr\.?\s*)?([a-z][a-z\s.'-]{1,40})/i)?.[1]
    if (doctorHint && wants(message, ['prescription', 'rx', 'medicine'])) {
      const docs = await Doctor.find({
        full_name: new RegExp(doctorHint.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i'),
      }).select('_id').limit(3).lean()
      if (docs.length) {
        rxFilter.doctor_id = { $in: docs.map((d) => d._id) }
      }
    }
    return Prescription.find(rxFilter).select(RX_FIELDS).sort({ created_at: -1 }).limit(10).lean()
  }

  const [{ assign, doctor: assignedDoctor }, ivs, rxs, appts, myPayments] = await Promise.all([
    activeAssignment(patient._id),
    HealthInterview.find({ patient_id: patient._id }).select(IV_FIELDS).sort({ created_at: -1 }).limit(8).lean(),
    loadRxs(),
    Appointment.find({ patient_id: patient._id }).select(APPT_FIELDS).sort({ scheduled_at: -1 }).limit(8).lean(),
    loadPaymentsForPatient(patient._id, { limit: 25 }),
  ])
  const doctors = await mapByIds(Doctor, [...rxs, ...appts].map((r) => r.doctor_id), DOCTOR_FIELDS)

  return {
    role_scope: 'patient_self_only',
    me: {
      patient_code: patient.patient_code,
      full_name: patient.full_name,
      email: patient.email,
      phone: patient.phone,
    },
    assigned_doctor: assignedDoctor
      ? {
          name: assignedDoctor.full_name,
          department: assignedDoctor.department,
          doctor_code: assignedDoctor.doctor_code,
          specialization: assignedDoctor.specialization || null,
        }
      : null,
    assignment_status: assign?.status || 'unassigned',
    symptoms: ivs.map((i) => ({
      id: i._id.toString(),
      symptoms: clip(i.symptoms, 160),
      duration: i.symptom_duration,
      status: i.status,
      created_at: i.created_at,
    })),
    prescriptions: rxs.map((r) => mapRx(r, patient, doctors.get(idOf(r.doctor_id)) || null)),
    appointments: appts.map((a) => ({
      appointment_number: a.appointment_number,
      status: a.status,
      scheduled_at: a.scheduled_at,
      doctor_name: doctors.get(idOf(a.doctor_id))?.full_name || null,
    })),
    // Always include own billing so Gemini can answer pending-payment questions.
    payments: myPayments,
    pending_payments_summary: {
      count: myPayments.pending_count,
      total_amount: myPayments.pending_total,
      currency: 'INR',
      items: (myPayments.payments || []).filter((p) => p.status === 'pending'),
    },
  }
}

async function buildMedicalContext(message) {
  const ctx = {
    role_scope: 'medical_pharmacy_and_prescriptions',
  }

  const wantsStock = wants(message, ['stock', 'medicine', 'inventory', 'available', 'quantity', 'sku', 'drug', 'list'])
  const wantsRx = wants(message, ['patient', 'pat-', 'prescription', 'rx', 'give', 'dispense'])
  const [pharmacy, matched] = await Promise.all([
    wantsStock ? loadMedicinesContext(message) : null,
    wantsRx ? findPatientsByQuery(message) : [],
  ])
  if (pharmacy) ctx.pharmacy = pharmacy

  let patientFilter = null
  if (wantsRx) {
    if (matched.length === 1) {
      patientFilter = matched[0]._id
      ctx.patient = {
        patient_code: matched[0].patient_code,
        full_name: matched[0].full_name,
      }
    } else if (matched.length > 1) {
      ctx.matched_patients = matched.map((p) => ({
        patient_code: p.patient_code,
        full_name: p.full_name,
      }))
    }
    const [prescriptions, orders] = await Promise.all([
      findPrescriptionsByQuery(message, patientFilter).then(hydratePrescriptions),
      patientFilter
        ? PharmacyOrder.find({ patient_id: patientFilter })
            .select('order_number status total_amount')
            .sort({ created_at: -1 })
            .limit(5)
            .lean()
        : null,
    ])
    ctx.prescriptions = prescriptions

    if (orders) {
      ctx.pharmacy_orders = orders.map((o) => ({
        order_number: o.order_number,
        status: o.status,
        total_amount: o.total_amount,
      }))
    }
  }

  // Default helpful stock snapshot if question is vague
  if (!ctx.pharmacy && !ctx.prescriptions) {
    ;[ctx.pharmacy, ctx.recent_issued_prescriptions] = await Promise.all([
      loadMedicinesContext(message),
      Prescription.find({ status: 'issued' }).select(RX_FIELDS).sort({ created_at: -1 }).limit(5).lean().then(hydratePrescriptions),
    ])
  }

  return ctx
}

function rulesAnswer(actor, message, context) {
  if (context?.access_denied) {
    return `${context.access_denied} ${DISCLAIMER}`
  }
  if (context?.error) {
    return `${context.error} ${DISCLAIMER}`
  }

  const lines = []
  lines.push(`CarePilot assistant (${actor.role}) — facts from your allowed data only.`)

  if (context.summary) {
    const s = context.summary
    lines.push(
      `Clinic snapshot: ${s.active_patients} patients, ${s.active_doctors} doctors, ${s.health_interviews} symptom forms, ${s.prescriptions} prescriptions, ${s.scheduled_appointments} scheduled visits, ${s.pending_payments} pending payments.`,
    )
  }

  if (context.me) {
    lines.push(`You are ${context.me.full_name} (${context.me.patient_code}).`)
    if (context.assigned_doctor) {
      lines.push(
        `Assigned doctor: ${context.assigned_doctor.name} · ${context.assigned_doctor.department}.`,
      )
    } else if (context.assignment_status === 'unassigned') {
      lines.push('No active doctor assignment yet.')
    }
  }

  if (context.doctors?.length) {
    lines.push(
      `Doctors (${context.doctors.length}): ${context.doctors
        .map((d) => `${d.full_name} (${d.doctor_code || '—'} · ${d.department})`)
        .join('; ')}.`,
    )
  }

  if (context.patients_directory?.length && asksAssignment(message)) {
    lines.push('Patient assignments:')
    for (const p of context.patients_directory.slice(0, 20)) {
      lines.push(
        `  · ${p.full_name} (${p.patient_code}) → ${p.assigned_doctor_name || 'unassigned'}${p.assigned_department ? ` · ${p.assigned_department}` : ''}`,
      )
    }
  }

  if (context.assigned_patients) {
    lines.push(
      `Your assigned patients (${context.assigned_patients.length}): ${context.assigned_patients
        .map((p) => `${p.full_name} (${p.patient_code})`)
        .join(', ') || 'none'}.`,
    )
  }

  if (context.matched_patients?.length) {
    for (const p of context.matched_patients) {
      const docName =
        p.assigned_doctor?.name || p.assigned_doctor || null
      lines.push(
        `Patient ${p.full_name} (${p.patient_code})${docName ? ` · assigned doctor: ${docName}` : ' · unassigned'}.`,
      )
      if (p.pending_payments?.length) {
        lines.push(
          `  Pending payments: ${p.pending_payments
            .map((pay) => `${pay.payment_number} ₹${pay.amount}`)
            .join(', ')}`,
        )
      }
    }
  }

  if (context.patient_details?.length) {
    for (const p of context.patient_details) {
      const sx = p.symptoms?.[0]?.symptoms
      lines.push(`${p.full_name} (${p.patient_code})${sx ? ` — latest symptoms: ${sx}` : ''}.`)
      if (p.prescriptions?.length) {
        lines.push(
          `  Rx: ${p.prescriptions
            .map((r) => `${r.prescription_number} [${r.status}]`)
            .join(', ')}`,
        )
      }
    }
  }

  if (context.symptoms?.length) {
    lines.push(
      `Your symptom forms: ${context.symptoms
        .map((s) => `${clip(s.symptoms, 80)} (${s.status})`)
        .join(' | ')}`,
    )
  }

  if (context.recent_symptom_forms?.length) {
    lines.push(`Recent symptom / interview forms (${context.recent_symptom_forms.length}):`)
    for (const s of context.recent_symptom_forms.slice(0, 10)) {
      lines.push(
        `  · ${s.patient_name || 'Patient'} (${s.patient_code || '—'}) — ${clip(s.symptoms, 100)} [${s.status}]`,
      )
    }
  }

  if (context.pending_payments_summary) {
    const s = context.pending_payments_summary
    lines.push(
      `Your pending payments: ${s.count} · total ₹${s.total_amount || 0}.`,
    )
    for (const p of (s.items || []).slice(0, 15)) {
      const link = p.prescription_number
        ? `Rx ${p.prescription_number}`
        : p.appointment_number
          ? `Visit ${p.appointment_number}`
          : p.notes || 'bill'
      lines.push(`  · ${p.payment_number} — ₹${p.amount} — ${link}`)
    }
  } else if (context.payments?.pending_payments?.length || context.payments?.count) {
    const list = context.payments.pending_payments || []
    lines.push(
      `Pending payments: ${context.payments.count ?? list.length} · total ₹${context.payments.total_amount ?? 0}.`,
    )
    for (const p of list.slice(0, 15)) {
      const who = `${p.patient_name || 'Patient'} (${p.patient_code || '—'})`
      const link = p.prescription_number
        ? `Rx ${p.prescription_number}`
        : p.appointment_number
          ? `Visit ${p.appointment_number}`
          : p.pharmacy_order_number
            ? `Order ${p.pharmacy_order_number}`
            : p.kind || 'bill'
      lines.push(`  · ${p.payment_number} — ${who} — ₹${p.amount} — ${link}`)
    }
  } else if (Array.isArray(context.payments) && context.payments.length) {
    lines.push(`Payments (${context.payments.length}):`)
    for (const p of context.payments.slice(0, 10)) {
      lines.push(
        `  · ${p.payment_number} [${p.status}] ₹${p.amount}${p.patient_name ? ` — ${p.patient_name}` : ''}`,
      )
    }
  }

  const stockFocused = wants(message, [
    'stock',
    'inventory',
    'quantity',
    'low stock',
    'available medicine',
  ])
  const paymentFocused = asksPaymentList(message)

  if (context.pharmacy?.medicines?.length) {
    const low = context.pharmacy.low_stock || []
    lines.push(
      `Medicines in view: ${context.pharmacy.count}. ${
        low.length
          ? `Low stock: ${low.map((m) => `${m.name} (${m.stock_qty})`).join(', ')}.`
          : 'No low-stock items in this list.'
      }`,
    )
    if (wants(message, ['list', 'available', 'all', 'stock', 'quantity'])) {
      lines.push(
        `Available: ${context.pharmacy.medicines
          .slice(0, 15)
          .map((m) => `${m.name} × ${m.stock_qty}`)
          .join('; ')}.`,
      )
    }
  }

  if (context.prescriptions?.length && !stockFocused && !paymentFocused) {
    for (const r of context.prescriptions.slice(0, 5)) {
      const meds = (r.items || []).map((i) => i.medicine_name).join(', ')
      lines.push(
        `Prescription ${r.prescription_number} [${r.status}]${r.doctor_name ? ` by ${r.doctor_name}` : ''}${r.patient_name ? ` for ${r.patient_name}` : ''}: ${meds || 'no lines'}.`,
      )
    }
  }

  if (context.appointments?.length) {
    lines.push(
      `Visits: ${context.appointments
        .slice(0, 5)
        .map((a) => `${a.appointment_number || ''} ${a.status} ${a.scheduled_at || ''}`.trim())
        .join(' | ')}`,
    )
  }

  lines.push(DISCLAIMER)
  return lines.join('\n')
}

function systemPromptForRole(role) {
  const common = `
You are CarePilot Assistant — a clinic care navigator chatbot.
Never diagnose disease. Never invent patient IDs, prescriptions, payments, stock numbers, or care-journey status.
Only state facts that appear in CONTEXT. If a requested record is missing or empty, say so plainly.
Answer only what was asked.
CONTEXT contains authoritative live clinic data from MongoDB.
IMPORTANT: If CONTEXT has arrays like doctors, patients_directory, matched_patients, payments, pending_payments_summary, symptoms — you MUST use them. Never say you "don't have" names or assignments when those arrays are present.
When listing, include every relevant row (name + code + key fields).
Product features you can explain (from live CONTEXT when present):
- Languages: English, Hindi, Tamil in landing, login, and app chrome
- Care journey progress: Booked → Visit → Rx → Paid
- Visits: List / Calendar / Waiting queue + Reschedule
- Doctor guided path: Complete visit → Issue Rx
- Doctor referral: Suggest another doctor (+ optional book). Referred doctor sees prior lab reports; without referral prior labs stay locked
- Payments: Doctor fee + Medicine fee; invoice PDF download after pay
- Care report PDF: grouped by symptom episode (visits + medicines per episode) plus labs/payments
- Lab reports ONLY at /app/reports (PDF + images); notifies admin, assigned doctor, patient
- Prescription scan ONLY at /app/prescriptions/new (images, PDF, DOC/DOCX, text) with extraction into draft Rx
- Admin Today board: pending fees, low stock, unread, waiting queue
- Single Analytics menu (charts + overview combined)
Always end with: ${DISCLAIMER}
Keep answers short and clear. For lists, include complete rows from CONTEXT.
`

  if (role === 'admin' || role === 'navigator') {
    return `${common}
Role: ADMIN — full clinic visibility.
- doctors[] = all doctor names
- patients_directory[] = patients with assigned_doctor_name
- matched_patients[] = detailed patient + assignment + symptoms + Rx + pending payments
Answer from these arrays. Explain Today board, referral ACL, separate lab vs Rx upload, and symptom-grouped care PDF when asked.`
  }
  if (role === 'doctor') {
    return `${common}
Role: DOCTOR — ONLY assigned patients in CONTEXT (symptoms, visits, your Rx). You may answer medicine stock. Refuse other patients. Mention Complete→Issue Rx, Suggest another doctor (+ book), prior-lab ACL via referral, and prescription scan on New Rx (not lab page) when relevant.`
  }
  if (role === 'patient') {
    return `${common}
Role: PATIENT — ONLY this patient's own data in CONTEXT:
- assigned_doctor, symptoms/interviews, appointments, prescriptions
- pending_payments_summary / payments (own billing only)
Refuse other patients and refuse pharmacy inventory/stock questions.
When asked about payments: if pending_payments_summary.count > 0, list those bills. If 0, say no pending payments.
Mention journey bar, invoice PDF, symptom-grouped care report PDF, and lab upload (not Rx scan) when asked.`
  }
  if (role === 'medical') {
    return `${common}
Role: MEDICAL — prescriptions (by patient or Rx number) and medicine stock / available medicines.
Do not expose unrelated admin analytics or other patients' payments unless present in CONTEXT.`
  }
  return common
}

async function buildContext(actor, message) {
  if (actor.role === 'admin' || actor.role === 'navigator') {
    return buildAdminContext(message)
  }
  if (actor.role === 'doctor') {
    return buildDoctorContext(actor, message)
  }
  if (actor.role === 'patient') {
    return buildPatientContext(actor, message)
  }
  if (actor.role === 'medical') {
    return buildMedicalContext(message)
  }
  throw httpError('Forbidden', 403)
}

function geminiFailureHint(error) {
  const e = String(error || '')
  if (e.includes('429') || e.toLowerCase().includes('quota')) {
    return 'Gemini API quota/rate limit reached — answered from live clinic data (rules). Add billing or wait, then retry for Gemini phrasing.'
  }
  if (e.includes('timeout')) {
    return 'AI provider took too long — answered from live clinic data (rules).'
  }
  if (e.includes('not_configured')) {
    return 'GEMINI_API_KEY not configured — answered from live clinic data (rules).'
  }
  if (e.includes('http_')) {
    return `Gemini unavailable (${e.slice(0, 80)}) — answered from live clinic data (rules).`
  }
  return 'Gemini unavailable — answered from live clinic data (rules).'
}

const INTERNAL_KEYS = new Set(['id', 'patient_id', 'doctor_id'])

function compactContext(context) {
  return JSON.stringify(context, (key, value) => {
    if (INTERNAL_KEYS.has(key)) return undefined
    if (value === null || value === '') return undefined
    return value
  })
}

function plainText(text) {
  return String(text || '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/^(\s*)\*\s+/gm, '$1• ')
    .trim()
}

export async function chatWithAssistant(actor, input = {}) {
  const message = String(input.message || '').trim()
  if (!message || message.length < 2) {
    throw httpError('Validation failed', 422, { message: 'Please enter a question.' })
  }
  if (message.length > 2000) {
    throw httpError('Validation failed', 422, { message: 'Message is too long (max 2000 characters).' })
  }

  const rawHistory = Array.isArray(input.history) ? input.history : []
  const last = rawHistory[rawHistory.length - 1]
  const priorHistory =
    last && last.role !== 'assistant' && String(last.content || '').trim() === message
      ? rawHistory.slice(0, -1)
      : rawHistory
  const history = priorHistory.slice(-4)
  const context = await buildContext(actor, message)

  if (context.access_denied) {
    return {
      reply: `${context.access_denied} ${DISCLAIMER}`,
      source: 'acl',
      role: actor.role,
      disclaimer: DISCLAIMER,
      gemini_configured: isLlmConfigured(),
      llm: { gemini: isGeminiConfigured(), groq: isGroqConfigured() },
    }
  }

  // Patient stock refuse even if somehow in context
  if (
    actor.role === 'patient' &&
    wants(message, ['stock', 'inventory', 'sku', 'warehouse', 'available medicine list'])
  ) {
    return {
      reply: `Medicine stock and full inventory are for clinic staff (admin, doctor, medical). You can ask about your own prescriptions and symptoms. ${DISCLAIMER}`,
      source: 'acl',
      role: actor.role,
      disclaimer: DISCLAIMER,
      gemini_configured: isLlmConfigured(),
      llm: { gemini: isGeminiConfigured(), groq: isGroqConfigured() },
    }
  }

  const historyBlock = history
    .map((h) => `${h.role === 'assistant' ? 'Assistant' : 'User'}: ${clip(String(h.content || '').replace(DISCLAIMER, ''), 300)}`)
    .join('\n')

  let reply = null
  let source = 'rules'
  let geminiError = null
  let geminiModel = null

  if (isLlmConfigured()) {
    const prompt = `${systemPromptForRole(actor.role)}

CONTEXT (authoritative clinic data — use these facts):
${compactContext(context).slice(0, 9000)}

CHAT HISTORY:
${historyBlock || '(none)'}

USER QUESTION:
${message}

Write the assistant reply now in plain text. Do not use JSON or markdown.`
    const ai = await generateAssistantReply(prompt)
    if (ai.reply) {
      reply = plainText(ai.reply)
      source = ai.provider || 'gemini'
      geminiModel = ai.model
    } else {
      geminiError = ai.error
    }
  } else {
    geminiError = 'not_configured'
  }

  if (!reply) {
    reply = rulesAnswer(actor, message, context)
    source = 'rules'
    if (geminiError) {
      reply = `${reply}\n\n(${geminiFailureHint(geminiError)})`
    }
  }

  if (!String(reply).includes('not a medical diagnosis')) {
    reply = `${reply.trim()} ${DISCLAIMER}`
  }

  return {
    reply,
    source,
    role: actor.role,
    disclaimer: DISCLAIMER,
    gemini_configured: isLlmConfigured(),
    llm: { gemini: isGeminiConfigured(), groq: isGroqConfigured() },
    gemini_model: geminiModel,
    gemini_error: geminiError,
    context_keys: Object.keys(context || {}),
  }
}

export function assistantHintsForRole(role, pathname = '') {
  const path = String(pathname || '')

  if (role === 'admin' || role === 'navigator') {
    if (path.startsWith('/app/guest-bookings')) {
      return [
        'Which guest booking should I confirm first?',
        'Match guest department to available doctors',
        'How do I convert a guest booking to a patient visit?',
      ]
    }
    if (path.startsWith('/app/health-interviews')) {
      return [
        'Run Care Agent on this intake',
        'Which intakes still need doctor assignment?',
        'Explain lifestyle score and specialist routing',
      ]
    }
    if (path.startsWith('/app/analytics')) {
      return [
        'What are the top bottlenecks this week?',
        'Summarize pending fees and low stock',
        'Which module needs attention today?',
      ]
    }
    return [
      'What is on the Today board?',
      'List all pending payments with patient names',
      'Which medicines are low on stock?',
      'Where is lab upload vs prescription scan?',
      'How does doctor referral unlock prior labs?',
    ]
  }
  if (role === 'doctor') {
    if (path.startsWith('/app/doctor-dashboard')) {
      return [
        'Summarize this patient for today\'s visit',
        'What should I do after marking visit complete?',
        'How do I issue Rx and auto-create medicine reminders?',
      ]
    }
    if (path.startsWith('/app/prescriptions')) {
      return [
        'How do I scan a prescription photo with OCR?',
        'Which medicines are unavailable in pharmacy stock?',
        'Explain this Rx to the patient in simple words',
      ]
    }
    return [
      'Who are my assigned patients?',
      'How do I Complete visit → Issue Rx?',
      'How do I suggest and book another doctor?',
      'How do I upload a prescription scan on New Rx?',
      'When can I see prior doctors lab reports?',
    ]
  }
  if (role === 'patient') {
    if (path.startsWith('/app/appointments')) {
      return [
        'When is my next visit?',
        'How do I book a revisit my doctor suggested?',
        'Can I reschedule my appointment?',
      ]
    }
    if (path.startsWith('/app/payments')) {
      return [
        'What bills are still pending?',
        'How do I download my invoice PDF?',
        'What happens after I pay?',
      ]
    }
    return [
      'What is my care journey progress?',
      'Who is my assigned doctor?',
      'Is there any pending payment from my side?',
      'How do I download my care report PDF grouped by symptoms?',
      'How do I upload a lab report (not a prescription)?',
    ]
  }
  if (role === 'medical') {
    if (path.startsWith('/app/pharmacy')) {
      return [
        'Which issued prescriptions are ready to give?',
        'Which medicines are low on stock?',
        'What happens when I mark a Rx as given?',
      ]
    }
    return [
      'Show issued prescriptions ready to give',
      'Which medicines are low on stock?',
      'Find prescription by patient name',
    ]
  }
  return ['How does CarePilot help?']
}

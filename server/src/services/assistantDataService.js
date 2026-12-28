import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Assignment } from '../models/Assignment.js'
import { ContactEnquiry } from '../models/ContactEnquiry.js'
import { Doctor } from '../models/Doctor.js'
import { DoctorReferral } from '../models/DoctorReferral.js'
import { FollowUp } from '../models/FollowUp.js'
import { GuestBookingRequest } from '../models/GuestBookingRequest.js'
import { HealthInterview } from '../models/HealthInterview.js'
import { LifestyleAnalysis } from '../models/LifestyleAnalysis.js'
import { MedicalReport } from '../models/MedicalReport.js'
import { Notification } from '../models/Notification.js'
import { Patient } from '../models/Patient.js'
import { Payment } from '../models/Payment.js'
import { PaymentAuditLog } from '../models/PaymentAuditLog.js'
import { PaymentCheckout } from '../models/PaymentCheckout.js'
import { PharmacyMedicine } from '../models/PharmacyMedicine.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'
import { SpecialistRecommendation } from '../models/SpecialistRecommendation.js'
import { StockRequest } from '../models/StockRequest.js'
import { User } from '../models/User.js'
import { cacheGet, cacheSet } from '../utils/memoryCache.js'
import { adminTodayBoard } from './adminTodayService.js'
import { getSlots } from './appointmentService.js'
import { integrationStatus } from './integrationService.js'
import { careProgressForPatient } from './journeyService.js'
import { nextStepForUser } from './nextStepService.js'
import { doctorAccessiblePatientIds } from './patientService.js'
import { listPayable } from './paymentService.js'
import { dispenseStatusBoard, listOrderableForPatient } from './pharmacyService.js'
import { listReports } from './reportService.js'
import { goldenCases } from './routingEvalService.js'
import { getPublicSiteContent } from './siteContentService.js'
import { staffTodayBoard } from './staffTodayService.js'

const ADMIN = ['admin', 'navigator']
const ALL = ['admin', 'navigator', 'doctor', 'patient', 'medical']

/* ---------- formatting ---------- */

export function clip(text, max = 200) {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim()
  return s.length <= max ? s : `${s.slice(0, max - 1)}…`
}

const pad = (n) => String(n).padStart(2, '0')
const idOf = (v) => (v ? String(v) : '')
const money = (v) => Math.round(Number(v || 0) * 100) / 100
const inr = (v) => `₹${money(v)}`

function day(d) {
  if (!d) return ''
  const x = new Date(d)
  if (Number.isNaN(x.getTime())) return ''
  return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}`
}

function when(d) {
  if (!d) return ''
  const x = new Date(d)
  if (Number.isNaN(x.getTime())) return ''
  return `${day(x)} ${pad(x.getHours())}:${pad(x.getMinutes())}`
}

function line(...parts) {
  return parts.filter((p) => p !== null && p !== undefined && p !== '' && p !== false).join(' | ')
}

function kv(label, value, max = 160) {
  if (value === null || value === undefined || value === '') return ''
  const s = clip(value, max)
  return s ? `${label}: ${s}` : ''
}

function escapeRx(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function and(...filters) {
  const list = filters.filter((f) => f && Object.keys(f).length)
  if (!list.length) return {}
  if (list.length === 1) return list[0]
  return { $and: list }
}

async function mapByIds(Model, ids, fields) {
  const unique = [...new Set(ids.filter(Boolean).map(String))]
  if (!unique.length) return new Map()
  const rows = await Model.find({ _id: { $in: unique } }).select(fields).lean()
  return new Map(rows.map((r) => [idOf(r._id), r]))
}

const patientsBy = (ids) => mapByIds(Patient, ids, 'patient_code full_name')
const doctorsBy = (ids) => mapByIds(Doctor, ids, 'doctor_code full_name department')
const usersBy = (ids) => mapByIds(User, ids, 'full_name role')

function who(p) {
  return p ? `${p.full_name} (${p.patient_code})` : ''
}
function doc(d) {
  return d ? `${d.full_name} (${d.doctor_code})` : ''
}

function meaningful(v) {
  const s = String(v || '').trim()
  return s && !/^(none reported|not provided|none)$/i.test(s) ? s : ''
}

function textOf(v) {
  if (v == null) return ''
  if (typeof v === 'string') return v
  if (typeof v === 'number') return String(v)
  if (Array.isArray(v)) return v.map(textOf).filter(Boolean).join('; ')
  if (typeof v === 'object') {
    const direct = v.text || v.note || v.summary || v.overview || v.label || v.name || v.test_name || v.medicine_name
    if (direct) return String(direct)
    return Object.entries(v)
      .filter(([k, x]) => !/id$/.test(k) && (typeof x === 'string' || typeof x === 'number'))
      .map(([k, x]) => `${k} ${x}`)
      .join(', ')
  }
  return ''
}

function listText(arr, max = 220) {
  return clip(
    (Array.isArray(arr) ? arr : [])
      .map(textOf)
      .filter((s) => s && s !== DISCLAIMER)
      .join('; '),
    max,
  )
}

function hoursText(hours) {
  const open = (hours || []).filter((h) => h.is_available)
  if (!open.length) return ''
  const groups = new Map()
  for (const h of open) {
    const span = `${String(h.start_time).slice(0, 5)}-${String(h.end_time).slice(0, 5)}`
    if (!groups.has(span)) groups.set(span, [])
    groups.get(span).push(String(h.day_of_week).slice(0, 3))
  }
  return [...groups].map(([span, days]) => `${days.join(',')} ${span}`).join('; ')
}

/* ---------- query understanding ---------- */

const TYPOS = [
  [/\bpayemnts?\b|\bpaymnts?\b|\bpaymets?\b/g, 'payment'],
  [/\bpatents?\b|\bpateints?\b/g, 'patient'],
  [/\bprescri?ptions?\b|\bperscriptions?\b/g, 'prescription'],
  [/\bsympt?oms?\b|\bsymtoms?\b/g, 'symptom'],
  [/\binteviews?\b/g, 'interview'],
  [/\binventry\b/g, 'inventory'],
  [/\bappoin?t?ments?\b|\bapointments?\b/g, 'appointment'],
  [/\bmedicins?\b|\bmedcines?\b/g, 'medicine'],
]

export function normalizeQuery(q) {
  let t = String(q || '').toLowerCase()
  for (const [rx, to] of TYPOS) t = t.replace(rx, to)
  return t
}

function has(t, words) {
  return words.some((w) => {
    if (/[^\x00-\x7f]/.test(w)) return t.includes(w)
    return new RegExp(`(^|[^a-z0-9])${escapeRx(w)}`).test(t)
  })
}

const CODE_RX = /\b(PAT|DOC|MED|RX|PAY|PO|FU|SR|CP)-(\d{8}-\d+|\d+)\b/gi

function codesIn(message) {
  const out = {}
  for (const m of String(message || '').matchAll(CODE_RX)) {
    const prefix = m[1].toUpperCase()
    const code = `${prefix}-${m[2]}`
    let key = prefix
    if (prefix === 'CP') key = m[2].includes('-') ? 'APPT' : 'PAT'
    ;(out[key] ||= []).push(code)
  }
  return out
}

const CODE_MODULE = {
  PAT: 'patients',
  DOC: 'doctors',
  MED: 'medicines',
  RX: 'prescriptions',
  PAY: 'payments',
  PO: 'pharmacy_orders',
  FU: 'reminders',
  SR: 'stock_requests',
  APPT: 'appointments',
}

function startOfDay(d = new Date()) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}
function addDays(d, n) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

function dateRangeIn(t) {
  const today = startOfDay()
  const iso = t.match(/\b(\d{4}-\d{2}-\d{2})\b/)
  if (iso) {
    const d = new Date(`${iso[1]}T00:00:00`)
    if (!Number.isNaN(d.getTime())) return { label: iso[1], from: d, to: addDays(d, 1) }
  }
  if (/\btoday\b|आज|இன்று/.test(t) && !/today'?s? board/.test(t)) return { label: 'today', from: today, to: addDays(today, 1) }
  if (/\btomorrow\b|நாளை/.test(t)) return { label: 'tomorrow', from: addDays(today, 1), to: addDays(today, 2) }
  if (/\byesterday\b|நேற்று/.test(t)) return { label: 'yesterday', from: addDays(today, -1), to: today }
  const lastN = t.match(/\b(?:last|past)\s+(\d{1,3})\s+days?\b/)
  if (lastN) return { label: `last ${lastN[1]} days`, from: addDays(today, -Number(lastN[1]) + 1), to: addDays(today, 1) }
  const nextN = t.match(/\bnext\s+(\d{1,3})\s+days?\b/)
  if (nextN) return { label: `next ${nextN[1]} days`, from: today, to: addDays(today, Number(nextN[1])) }
  if (/\b(last|past) week\b/.test(t)) return { label: 'last 7 days', from: addDays(today, -6), to: addDays(today, 1) }
  if (/\bnext week\b/.test(t)) return { label: 'next 7 days', from: today, to: addDays(today, 7) }
  if (/\bthis week\b/.test(t)) {
    const monday = addDays(today, -((today.getDay() + 6) % 7))
    return { label: 'this week', from: monday, to: addDays(monday, 7) }
  }
  if (/\bthis month\b/.test(t)) {
    const from = new Date(today.getFullYear(), today.getMonth(), 1)
    return { label: 'this month', from, to: new Date(today.getFullYear(), today.getMonth() + 1, 1) }
  }
  if (/\b(last|past) month\b/.test(t)) {
    return {
      label: 'last month',
      from: new Date(today.getFullYear(), today.getMonth() - 1, 1),
      to: new Date(today.getFullYear(), today.getMonth(), 1),
    }
  }
  return null
}

const STATUS_WORDS = {
  payments: {
    pending: /\b(pending|unpaid|due|outstanding|owe|owed|balance|not (yet )?paid|to pay|payable)\b|बकाया|நிலுவை/,
    paid: /\b(paid|completed?|success(ful)?|received|collected|settled|done|cleared|revenue|income|earnings?)\b|भुगतान हो|செலுத்திய/,
    failed: /\b(failed|failure|declined)\b/,
  },
  appointments: {
    scheduled: /\b(scheduled|upcoming|booked|next|waiting|queue|pending)\b/,
    completed: /\b(completed?|done|finished|attended|past)\b/,
    cancelled: /\b(cancel+ed|cancel)\b/,
    no_show: /\b(no[ -_]?show|missed)\b/,
  },
  prescriptions: {
    draft: /\bdrafts?\b/,
    issued: /\b(issued|active)\b/,
    cancelled: /\bcancel+ed\b/,
  },
  pharmacy_orders: {
    pending: /\bpending\b/,
    fulfilled: /\b(fulfilled|completed?|dispensed|given|delivered)\b/,
    cancelled: /\bcancel+ed\b/,
  },
  reminders: {
    scheduled: /\b(scheduled|upcoming|pending|open|due|overdue)\b/,
    completed: /\b(completed?|done)\b/,
    cancelled: /\bcancel+ed\b/,
  },
  symptom_forms: {
    submitted: /\b(submitted|pending|unreviewed|new)\b/,
    reviewed: /\breviewed\b/,
    routed: /\brouted\b/,
  },
  lab_reports: {
    uploaded: /\buploaded\b/,
    processed: /\bprocessed\b/,
    failed: /\bfailed\b/,
  },
  referrals: {
    suggested: /\b(suggested|pending)\b/,
    booked: /\bbooked\b/,
    cancelled: /\bcancel+ed\b/,
  },
  assignments: {
    active: /\bactive\b/,
    released: /\breleased\b/,
    completed: /\bcompleted\b/,
  },
  stock_requests: {
    pending: /\bpending\b/,
    approved: /\bapproved\b/,
    rejected: /\brejected\b/,
    cancelled: /\bcancel+ed\b/,
  },
  contact_enquiries: {
    new: /\b(new|unread|pending|open)\b/,
    read: /\bread\b/,
    closed: /\bclosed\b/,
  },
  guest_bookings: {
    new: /\b(new|pending|open)\b/,
    contacted: /\bcontacted\b/,
    booked: /\bbooked\b/,
    closed: /\bclosed\b/,
  },
  payment_checkouts: {
    created: /\b(created|pending|abandoned)\b/,
    paid: /\b(paid|completed)\b/,
    failed: /\bfailed\b/,
  },
}

function statusIn(key, t) {
  const table = STATUS_WORDS[key]
  if (!table) return null
  let hits = Object.entries(table).filter(([, rx]) => rx.test(t)).map(([s]) => s)
  if (key === 'payments' && /\bnot (yet )?paid\b/.test(t)) hits = hits.filter((s) => s !== 'paid')
  return hits.length === 1 ? hits[0] : null
}

const GENERIC_NAME_PARTS = new Set([
  'demo', 'patient', 'doctor', 'admin', 'medical', 'test', 'user', 'care', 'clinic', 'hospital',
  'general', 'medicine', 'the', 'and', 'for', 'with', 'from', 'about', 'list', 'show', 'staff',
])

function nameHit(t, name) {
  const full = String(name || '').toLowerCase().replace(/^dr\.?\s+/, '').trim()
  if (full.length < 3) return 0
  if (new RegExp(`(^|[^\\p{L}])${escapeRx(full)}($|[^\\p{L}])`, 'u').test(t)) return 2
  const parts = full.split(/\s+/).filter((p) => p.length >= 4 && !GENERIC_NAME_PARTS.has(p))
  return parts.some((p) => new RegExp(`(^|[^\\p{L}])${escapeRx(p)}($|[^\\p{L}])`, 'u').test(t)) ? 1 : 0
}

function matchNames(t, rows, field = 'full_name') {
  const scored = rows.map((r) => [r, nameHit(t, r[field])]).filter(([, s]) => s > 0)
  if (!scored.length) return []
  const best = Math.max(...scored.map(([, s]) => s))
  return scored.filter(([, s]) => s === best).map(([r]) => r).slice(0, 5)
}

/* ---------- access scope ---------- */

async function buildScope(actor) {
  const role = actor.role
  const scope = { role, actor, isAdmin: ADMIN.includes(role), patientIds: null, doctor: null, patient: null }
  if (role === 'patient') {
    const mine = await Patient.find({ user_id: actor._id }).select('_id patient_code full_name').lean()
    scope.patientIds = mine.map((p) => p._id)
    scope.patient = mine[0] || null
  } else if (role === 'doctor') {
    const [doctor, ids] = await Promise.all([
      Doctor.findOne({ user_id: actor._id }).select('_id doctor_code full_name department').lean(),
      doctorAccessiblePatientIds(actor._id),
    ])
    scope.doctor = doctor
    scope.patientIds = ids
  }
  return scope
}

const byPatient = (s) => (s.patientIds ? { patient_id: { $in: s.patientIds } } : {})
const byDoctorOrPatient = (s) => (s.role === 'doctor' ? { doctor_id: s.doctor._id } : byPatient(s))

async function reportScope(s) {
  if (s.role !== 'doctor') return byPatient(s)
  const first = await listReports(s.actor, { per_page: 50 })
  const ids = first.items.map((r) => r.id)
  const pages = Math.min(first.pagination.total_pages, 10)
  if (pages > 1) {
    const rest = await Promise.all(
      Array.from({ length: pages - 1 }, (_, i) => listReports(s.actor, { per_page: 50, page: i + 2 })),
    )
    for (const r of rest) ids.push(...r.items.map((x) => x.id))
  }
  return { _id: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } }
}

/* ---------- modules ---------- */

const MODULES = [
  {
    key: 'patients',
    label: 'Patients',
    roles: ALL,
    model: Patient,
    group: 'is_active',
    groupLabel: (v) => (v ? 'active' : 'inactive'),
    words: ['patient', 'people', 'profile', 'blood group', 'address', 'allerg', 'medical history', 'gender', 'मरीज', 'रोगी', 'நோயாளி'],
    scope: (s) => (s.patientIds ? { _id: { $in: s.patientIds } } : {}),
    patientField: '_id',
    code: ['PAT', 'patient_code'],
    sort: { full_name: 1 },
    dateField: 'created_at',
    fields: 'patient_code full_name email phone date_of_birth gender blood_group address allergies medical_history is_active created_at',
    async rows(list, detail) {
      const assigns = await Assignment.find({ patient_id: { $in: list.map((p) => p._id) }, status: 'active' })
        .select('patient_id doctor_id').sort({ created_at: -1 }).lean()
      const map = new Map()
      for (const a of assigns) if (!map.has(idOf(a.patient_id))) map.set(idOf(a.patient_id), a.doctor_id)
      const docs = await doctorsBy([...map.values()])
      return list.map((p) => {
        const d = docs.get(idOf(map.get(idOf(p._id))))
        return line(
          p.patient_code, p.full_name, p.email, p.phone,
          d ? `assigned doctor: ${doc(d)} ${d.department}` : 'unassigned',
          p.is_active === false && 'inactive',
          detail && p.gender !== 'unspecified' && kv('gender', p.gender),
          detail && p.blood_group !== 'unknown' && kv('blood', p.blood_group),
          detail && kv('dob', day(p.date_of_birth)),
          detail && kv('address', p.address),
          detail && kv('allergies', meaningful(p.allergies)),
          detail && kv('history', meaningful(p.medical_history)),
        )
      })
    },
  },
  {
    key: 'doctors',
    label: 'Doctors',
    roles: ALL,
    model: Doctor,
    group: 'is_active',
    groupLabel: (v) => (v ? 'active' : 'inactive'),
    words: ['doctor', 'physician', 'specialist', 'department', 'specializ', 'specialis', 'consultation fee', 'working hour', 'availability', 'डॉक्टर', 'चिकित्सक', 'மருத்துவர்', 'டாக்டர்'],
    scope: (s) => (s.isAdmin ? {} : { is_active: true }),
    doctorField: '_id',
    code: ['DOC', 'doctor_code'],
    sort: { full_name: 1 },
    dateField: 'created_at',
    fields: 'doctor_code full_name email phone department specialization consultation_fee bio is_active working_hours',
    async rows(list, detail, s) {
      return list.map((d) => {
        const contact = s.isAdmin || s.role === 'patient' || s.role === 'medical' || idOf(s.doctor?._id) === idOf(d._id)
        return line(
          d.doctor_code, d.full_name, d.department, d.specialization, `fee ${inr(d.consultation_fee)}`,
          d.is_active === false && 'inactive',
          detail && contact && d.email,
          detail && contact && d.phone,
          detail && kv('hours', hoursText(d.working_hours), 140),
          detail && kv('bio', d.bio, 120),
        )
      })
    },
  },
  {
    key: 'appointments',
    label: 'Visits / appointments',
    roles: [...ADMIN, 'doctor', 'patient'],
    model: Appointment,
    words: ['appointment', 'visit', 'schedul', 'slot', 'booking', 'booked', 'queue', 'waiting', 'calendar', 'reschedul', 'no show', 'no-show', 'revisit', 'consultation', 'doctor desk', 'अपॉइंटमेंट', 'मुलाकात', 'சந்திப்பு', 'முன்பதிவு'],
    scope: byDoctorOrPatient,
    patientField: 'patient_id',
    doctorField: 'doctor_id',
    code: ['APPT', 'appointment_number'],
    sort: { scheduled_at: -1 },
    dateField: 'scheduled_at',
    fields: 'appointment_number status scheduled_at patient_id doctor_id fee notes completed_at discussion_summary discussion_raw suggested_revisit_on revisit_notes',
    async rows(list, detail) {
      const [ps, ds, pays] = await Promise.all([
        patientsBy(list.map((a) => a.patient_id)),
        doctorsBy(list.map((a) => a.doctor_id)),
        Payment.find({ appointment_id: { $in: list.map((a) => a._id) } }).select('appointment_id status payment_number').lean(),
      ])
      const pay = new Map()
      for (const p of pays) {
        const k = idOf(p.appointment_id)
        if (!pay.has(k) || p.status === 'paid') pay.set(k, p)
      }
      return list.map((a) => {
        const d = ds.get(idOf(a.doctor_id))
        const p = pay.get(idOf(a._id))
        return line(
          a.appointment_number, a.status, when(a.scheduled_at), who(ps.get(idOf(a.patient_id))),
          d && `${doc(d)} ${d.department}`,
          a.fee > 0 && `fee ${inr(a.fee)}${p ? ` ${p.status} (${p.payment_number})` : a.status === 'completed' ? ' unpaid' : ''}`,
          detail && kv('notes', a.notes),
          detail && kv('discussion', a.discussion_summary || a.discussion_raw, 220),
          detail && kv('revisit', day(a.suggested_revisit_on)),
          detail && kv('revisit notes', a.revisit_notes),
        )
      })
    },
  },
  {
    key: 'payments',
    label: 'Payments',
    roles: ALL,
    model: Payment,
    amount: 'amount',
    words: ['payment', 'paid', 'pay', 'bill', 'fee', 'invoice', 'revenue', 'income', 'earning', 'balance', 'outstanding', 'upi', 'cash', 'card', 'razorpay', 'transaction', 'collect', 'money', 'amount', 'refund', 'भुगतान', 'फीस', 'बिल', 'கட்டணம்', 'பணம்', 'செலுத்த'],
    scope: (s) =>
      s.role === 'medical'
        ? { $or: [{ pharmacy_order_id: { $ne: null } }, { status: 'pending', appointment_id: { $ne: null } }] }
        : byPatient(s),
    patientField: 'patient_id',
    code: ['PAY', 'payment_number'],
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'payment_number patient_id appointment_id pharmacy_order_id amount method reference status paid_at notes payment_channel received_by_user_id manual_note created_at',
    extraFilter(t) {
      const methods = ['upi', 'card', 'cash'].filter((m) => new RegExp(`\\b${m}\\b`).test(t))
      const f = {}
      if (methods.length === 1) f.method = methods[0]
      const doctorFee = /\b(doctor|consultation|visit) fees?\b/.test(t)
      const medFee = /\b(medicine|pharmacy|prescription) (fees?|bills?|payments?)\b/.test(t)
      if (doctorFee && !medFee) f.appointment_id = { $ne: null }
      if (medFee && !doctorFee) f.pharmacy_order_id = { $ne: null }
      return f
    },
    async rows(list, detail) {
      const [ps, as, os, us] = await Promise.all([
        patientsBy(list.map((r) => r.patient_id)),
        mapByIds(Appointment, list.map((r) => r.appointment_id), 'appointment_number doctor_id'),
        mapByIds(PharmacyOrder, list.map((r) => r.pharmacy_order_id), 'order_number prescription_id'),
        detail ? usersBy(list.map((r) => r.received_by_user_id)) : new Map(),
      ])
      const [ds, rx] = await Promise.all([
        doctorsBy([...as.values()].map((a) => a.doctor_id)),
        mapByIds(Prescription, [...os.values()].map((o) => o.prescription_id), 'prescription_number'),
      ])
      return list.map((r) => {
        const a = as.get(idOf(r.appointment_id))
        const o = os.get(idOf(r.pharmacy_order_id))
        const kind = r.appointment_id
          ? `Doctor fee ${a?.appointment_number || ''} ${ds.get(idOf(a?.doctor_id))?.full_name || ''}`.trim()
          : r.pharmacy_order_id
            ? `Medicine fee ${o?.order_number || ''} ${rx.get(idOf(o?.prescription_id))?.prescription_number || ''}`.trim()
            : 'Other'
        return line(
          r.payment_number, r.status, inr(r.amount), r.method, who(ps.get(idOf(r.patient_id))), kind,
          r.paid_at ? `paid ${when(r.paid_at)}` : `created ${day(r.created_at)}`,
          detail && kv('channel', r.payment_channel),
          detail && kv('received by', us.get(idOf(r.received_by_user_id))?.full_name),
          detail && kv('notes', r.notes || r.manual_note, 100),
        )
      })
    },
  },
  {
    key: 'prescriptions',
    label: 'Prescriptions',
    roles: ALL,
    model: Prescription,
    words: ['prescription', 'prescrib', 'rx', 'dosage', 'dose', 'tablet', 'medicine', 'medication', 'drug', 'पर्चा', 'दवा', 'மருந்து'],
    scope: byDoctorOrPatient,
    patientField: 'patient_id',
    doctorField: 'doctor_id',
    code: ['RX', 'prescription_number'],
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'prescription_number status patient_id doctor_id items unavailable_items notes source scan_file_name explanation issued_at created_at',
    medicineFilter: (names) => ({ 'items.medicine_name': { $in: names.map((n) => new RegExp(`^${escapeRx(n)}$`, 'i')) } }),
    async rows(list, detail) {
      const [ps, ds] = await Promise.all([patientsBy(list.map((r) => r.patient_id)), doctorsBy(list.map((r) => r.doctor_id))])
      return list.map((r) =>
        line(
          r.prescription_number, r.status, who(ps.get(idOf(r.patient_id))), doc(ds.get(idOf(r.doctor_id))),
          day(r.issued_at || r.created_at),
          kv('items', (r.items || []).map((i) =>
            detail
              ? `${i.medicine_name} ${i.dosage} ${i.frequency} for ${i.duration} x${i.quantity || 1}${i.instructions ? ` (${i.instructions})` : ''}`
              : i.medicine_name,
          ).join('; '), detail ? 400 : 140),
          detail && kv('unavailable', listText(r.unavailable_items, 120)),
          detail && r.source === 'scan' && `scanned ${r.scan_file_name || ''}`.trim(),
          detail && kv('notes', r.notes),
          detail && kv('explanation', textOf(r.explanation), 160),
        ),
      )
    },
  },
  {
    key: 'symptom_forms',
    label: 'Symptom forms',
    roles: ALL,
    model: HealthInterview,
    words: ['symptom', 'interview', 'intake', 'health form', 'complaint', 'diet', 'sleep', 'smoking', 'alcohol', 'stress', 'exercise', 'allerg', 'care agent', 'लक्षण', 'அறிகுறி'],
    scope: byPatient,
    patientField: 'patient_id',
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'patient_id symptoms symptom_duration allergies medical_history current_medicines diet exercise sleep_hours water_intake_liters smoking alcohol stress_level coordinator_summary status attachments.file_name attachments.doc_type ocr_lab_items ocr_unavailable_medicines ocr_unavailable_tests created_at',
    async rows(list, detail) {
      const ps = await patientsBy(list.map((r) => r.patient_id))
      return list.map((r) =>
        line(
          who(ps.get(idOf(r.patient_id))), r.status, day(r.created_at),
          kv('symptoms', r.symptoms, detail ? 220 : 110), kv('duration', r.symptom_duration, 40),
          detail && kv('allergies', meaningful(r.allergies), 80),
          detail && kv('history', meaningful(r.medical_history), 100),
          detail && kv('current medicines', meaningful(r.current_medicines), 100),
          detail && kv('diet', meaningful(r.diet), 60),
          detail && kv('exercise', meaningful(r.exercise), 60),
          detail && r.sleep_hours != null && `sleep ${r.sleep_hours}h`,
          detail && r.water_intake_liters != null && `water ${r.water_intake_liters}L`,
          detail && `smoking ${r.smoking}, alcohol ${r.alcohol}, stress ${r.stress_level}`,
          detail && kv('summary', r.coordinator_summary, 160),
          detail && kv('attachments', (r.attachments || []).map((a) => `${a.file_name} (${a.doc_type})`).join(', '), 100),
          detail && kv('lab items', listText(r.ocr_lab_items, 100)),
          detail && kv('unavailable', listText([...(r.ocr_unavailable_medicines || []), ...(r.ocr_unavailable_tests || [])], 100)),
        ),
      )
    },
  },
  {
    key: 'lifestyle_analyses',
    label: 'Lifestyle analyses',
    roles: ALL,
    model: LifestyleAnalysis,
    group: 'overall_band',
    words: ['lifestyle', 'wellness', 'health score', 'habit'],
    scope: byPatient,
    patientField: 'patient_id',
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'patient_id overall_score overall_band factors recommendations summary_text created_at',
    async rows(list, detail) {
      const ps = await patientsBy(list.map((r) => r.patient_id))
      return list.map((r) =>
        line(
          who(ps.get(idOf(r.patient_id))), `score ${r.overall_score}`, r.overall_band, day(r.created_at),
          kv('summary', r.summary_text, 160),
          detail && kv('factors', (r.factors || []).map((f) => (f?.label ? `${f.label} ${f.score}` : textOf(f))).join(', '), 160),
          detail && kv('advice', listText(r.recommendations, 200)),
        ),
      )
    },
  },
  {
    key: 'specialist_recommendations',
    label: 'Specialist recommendations',
    roles: ALL,
    model: SpecialistRecommendation,
    group: 'priority',
    words: ['recommend', 'routing', 'routed', 'priority', 'urgent', 'specialist', 'suggested department', 'care agent'],
    scope: byPatient,
    patientField: 'patient_id',
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'patient_id department priority reason created_at',
    async rows(list) {
      const ps = await patientsBy(list.map((r) => r.patient_id))
      return list.map((r) => line(who(ps.get(idOf(r.patient_id))), r.department, r.priority, kv('reason', r.reason, 160), day(r.created_at)))
    },
  },
  {
    key: 'assignments',
    label: 'Doctor assignments',
    roles: ALL,
    model: Assignment,
    words: ['assign', 'unassign', 'my doctor', 'their doctor', 'which doctor', 'released'],
    scope: (s) => (s.role === 'doctor' ? { doctor_id: s.doctor._id } : byPatient(s)),
    patientField: 'patient_id',
    doctorField: 'doctor_id',
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'patient_id doctor_id recommended_department notes status created_at',
    async rows(list, detail) {
      const [ps, ds] = await Promise.all([patientsBy(list.map((r) => r.patient_id)), doctorsBy(list.map((r) => r.doctor_id))])
      return list.map((r) => {
        const d = ds.get(idOf(r.doctor_id))
        return line(who(ps.get(idOf(r.patient_id))), d && `${doc(d)} ${d.department}`, r.status, day(r.created_at), detail && kv('notes', r.notes, 100))
      })
    },
  },
  {
    key: 'referrals',
    label: 'Doctor referrals',
    roles: [...ADMIN, 'doctor', 'patient'],
    model: DoctorReferral,
    words: ['referr', 'refer', 'suggest another', 'second opinion', 'another doctor'],
    scope: (s) =>
      s.role === 'doctor'
        ? { $or: [{ from_doctor_id: s.doctor._id }, { to_doctor_id: s.doctor._id }, { patient_id: { $in: s.patientIds } }] }
        : byPatient(s),
    patientField: 'patient_id',
    doctorFilter: (ids) => ({ $or: [{ from_doctor_id: { $in: ids } }, { to_doctor_id: { $in: ids } }] }),
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'patient_id from_doctor_id to_doctor_id reason department status created_at',
    async rows(list) {
      const [ps, ds] = await Promise.all([
        patientsBy(list.map((r) => r.patient_id)),
        doctorsBy(list.flatMap((r) => [r.from_doctor_id, r.to_doctor_id])),
      ])
      return list.map((r) => {
        const to = ds.get(idOf(r.to_doctor_id))
        return line(who(ps.get(idOf(r.patient_id))), `${doc(ds.get(idOf(r.from_doctor_id)))} → ${doc(to)}`, r.department || to?.department, r.status, kv('reason', r.reason, 120), day(r.created_at))
      })
    },
  },
  {
    key: 'lab_reports',
    label: 'Lab reports',
    roles: [...ADMIN, 'doctor', 'patient'],
    model: MedicalReport,
    words: ['lab', 'report', 'test result', 'blood test', 'diagnos', 'scan result', 'x-ray', 'xray', 'रिपोर्ट', 'அறிக்கை'],
    scope: reportScope,
    patientField: 'patient_id',
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'patient_id title file_name status summary_text extracted_text lab_items unavailable_tests detected_amount created_at',
    async rows(list, detail) {
      const ps = await patientsBy(list.map((r) => r.patient_id))
      return list.map((r) =>
        line(
          r.title, who(ps.get(idOf(r.patient_id))), r.status, day(r.created_at),
          kv('summary', r.summary_text || (detail ? r.extracted_text : ''), detail ? 220 : 100),
          detail && kv('results', (r.lab_items || []).map((i) => `${i.test_name} ${i.value}${i.unit ? ` ${i.unit}` : ''}${i.flag && i.flag !== 'unknown' ? ` (${i.flag})` : ''}`).join('; '), 300),
          detail && kv('unreadable', listText(r.unavailable_tests, 80)),
          detail && r.detected_amount != null && `detected amount ${inr(r.detected_amount)}`,
        ),
      )
    },
  },
  {
    key: 'medicines',
    label: 'Pharmacy inventory',
    roles: [...ADMIN, 'doctor', 'medical'],
    model: PharmacyMedicine,
    group: 'is_active',
    groupLabel: (v) => (v ? 'active' : 'inactive'),
    words: ['stock', 'inventory', 'medicine', 'medication', 'drug', 'sku', 'pharmacy', 'tablet', 'capsule', 'syrup', 'quantity', 'reorder', 'price', 'स्टॉक', 'दवा', 'மருந்து', 'இருப்பு'],
    scope: (s) => (s.isAdmin ? {} : { is_active: true }),
    code: ['MED', 'sku'],
    sort: { name: 1 },
    dateField: 'created_at',
    fields: 'sku name strength form stock_qty reorder_level unit_price is_active',
    medicineFilter: (names) => ({ name: { $in: names } }),
    extraFilter(t) {
      if (/\b(out of stock|unavailable|no stock)\b/.test(t)) return { stock_qty: { $lte: 0 } }
      if (/\b(low|restock|running out|short)\b/.test(t)) return { $expr: { $lte: ['$stock_qty', '$reorder_level'] } }
      return {}
    },
    async rows(list) {
      return list.map((m) =>
        line(
          m.sku, m.name, m.strength, m.form, `stock ${m.stock_qty}`, `reorder at ${m.reorder_level}`, `${inr(m.unit_price)} each`,
          Number(m.stock_qty) <= Number(m.reorder_level) && 'LOW STOCK',
          m.is_active === false && 'inactive',
        ),
      )
    },
  },
  {
    key: 'pharmacy_orders',
    label: 'Pharmacy orders',
    roles: ALL,
    model: PharmacyOrder,
    amount: 'total_amount',
    words: ['order', 'pharmacy', 'dispens', 'fulfil', 'pickup', 'pick up', 'given', 'give medicine', 'ready to give'],
    scope: byPatient,
    patientField: 'patient_id',
    code: ['PO', 'order_number'],
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'order_number patient_id prescription_id status items total_amount fulfilled_at notes created_at',
    medicineFilter: (names) => ({ 'items.medicine_name': { $in: names.map((n) => new RegExp(`^${escapeRx(n)}$`, 'i')) } }),
    async rows(list, detail) {
      const [ps, rx] = await Promise.all([
        patientsBy(list.map((r) => r.patient_id)),
        mapByIds(Prescription, list.map((r) => r.prescription_id), 'prescription_number'),
      ])
      return list.map((r) =>
        line(
          r.order_number, r.status, inr(r.total_amount), who(ps.get(idOf(r.patient_id))),
          rx.get(idOf(r.prescription_id))?.prescription_number, day(r.fulfilled_at || r.created_at),
          kv('items', (r.items || []).map((i) => `${i.medicine_name} x${i.quantity}`).join('; '), detail ? 240 : 100),
          detail && kv('notes', r.notes, 100),
        ),
      )
    },
  },
  {
    key: 'stock_requests',
    label: 'Stock requests',
    roles: [...ADMIN, 'medical'],
    model: StockRequest,
    words: ['stock request', 'restock', 'request', 'new medicine', 'approv', 'reject'],
    scope: (s) => (s.role === 'medical' ? { requested_by_user_id: s.actor._id } : {}),
    code: ['SR', 'request_number'],
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'request_number request_type status medicine_name form strength quantity unit_price notes admin_notes requested_by_user_id reviewed_by_user_id created_at',
    async rows(list, detail) {
      const us = await usersBy(list.flatMap((r) => [r.requested_by_user_id, r.reviewed_by_user_id]))
      return list.map((r) =>
        line(
          r.request_number, r.request_type, r.status, `${r.medicine_name} ${r.strength || ''} x${r.quantity}`,
          kv('by', us.get(idOf(r.requested_by_user_id))?.full_name),
          kv('reviewed by', us.get(idOf(r.reviewed_by_user_id))?.full_name),
          day(r.created_at),
          detail && kv('notes', r.notes, 100),
          detail && kv('admin notes', r.admin_notes, 100),
        ),
      )
    },
  },
  {
    key: 'reminders',
    label: 'Reminders / follow-ups',
    roles: ALL,
    model: FollowUp,
    words: ['remind', 'follow up', 'follow-up', 'followup', 'revisit', 'overdue', 'रिमाइंडर', 'நினைவூட்டல்'],
    scope: byPatient,
    patientField: 'patient_id',
    code: ['FU', 'reminder_number'],
    sort: { due_at: -1 },
    dateField: 'due_at',
    fields: 'reminder_number patient_id type title message due_at status medicine_name dosage frequency',
    async rows(list, detail) {
      const ps = await patientsBy(list.map((r) => r.patient_id))
      return list.map((r) =>
        line(
          r.reminder_number, r.type, r.status, `due ${when(r.due_at)}`, who(ps.get(idOf(r.patient_id))), clip(r.title, 80),
          detail && kv('message', r.message, 120),
          detail && r.medicine_name && `${r.medicine_name} ${r.dosage || ''} ${r.frequency || ''}`.trim(),
        ),
      )
    },
  },
  {
    key: 'notifications',
    label: 'Messages / notifications',
    roles: ALL,
    model: Notification,
    group: 'is_read',
    groupLabel: (v) => (v ? 'read' : 'unread'),
    words: ['notification', 'message', 'unread', 'inbox', 'alert', 'sms', 'सूचना', 'संदेश', 'அறிவிப்பு', 'செய்தி'],
    scope: (s) => ({ user_id: s.actor._id }),
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'title body channel delivery_status priority is_read created_at',
    extraFilter(t) {
      if (/\bunread\b/.test(t)) return { is_read: false }
      if (/\burgent\b/.test(t)) return { priority: 'urgent' }
      return {}
    },
    async rows(list, detail) {
      return list.map((r) =>
        line(r.is_read ? 'read' : 'unread', clip(r.title, 80), clip(r.body, detail ? 180 : 90), r.channel, r.priority === 'urgent' && 'urgent', r.delivery_status !== 'sent' && r.delivery_status, when(r.created_at)),
      )
    },
  },
  {
    key: 'contact_enquiries',
    label: 'Contact enquiries',
    roles: ADMIN,
    model: ContactEnquiry,
    words: ['enquir', 'inquir', 'contact', 'feedback', 'lead', 'पूछताछ', 'விசாரணை'],
    scope: () => ({}),
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'full_name phone email message status admin_notes created_at',
    async rows(list, detail) {
      return list.map((r) => line(r.full_name, r.phone, r.email, r.status, day(r.created_at), kv('message', r.message, detail ? 200 : 100), detail && kv('admin notes', r.admin_notes, 100)))
    },
  },
  {
    key: 'guest_bookings',
    label: 'Guest bookings',
    roles: ADMIN,
    model: GuestBookingRequest,
    words: ['guest', 'walk-in', 'walk in', 'booking request', 'website booking'],
    scope: () => ({}),
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'full_name phone email department preferred_date message status created_at',
    async rows(list, detail) {
      return list.map((r) => line(r.full_name, r.phone, r.email, r.department, kv('preferred', r.preferred_date), r.status, day(r.created_at), detail && kv('message', r.message, 160)))
    },
  },
  {
    key: 'payment_audit',
    label: 'Payment audit log',
    roles: ADMIN,
    model: PaymentAuditLog,
    group: 'action',
    amount: 'amount',
    words: ['audit', 'collected by', 'received by', 'who collected', 'manual collect', 'webhook'],
    scope: () => ({}),
    patientField: 'patient_id',
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'payment_number patient_id action amount method payment_channel received_by_name received_by_role note created_at',
    async rows(list) {
      const ps = await patientsBy(list.map((r) => r.patient_id))
      return list.map((r) => line(r.payment_number, r.action, inr(r.amount), r.method, who(ps.get(idOf(r.patient_id))), r.received_by_name && `by ${r.received_by_name} (${r.received_by_role || ''})`, when(r.created_at), kv('note', r.note, 80)))
    },
  },
  {
    key: 'payment_checkouts',
    label: 'Online checkouts',
    roles: ADMIN,
    model: PaymentCheckout,
    amount: 'total_amount',
    words: ['checkout', 'razorpay', 'gateway'],
    scope: () => ({}),
    patientField: 'patient_id',
    sort: { created_at: -1 },
    dateField: 'created_at',
    fields: 'patient_id items.label items.amount total_amount status created_at',
    async rows(list) {
      const ps = await patientsBy(list.map((r) => r.patient_id))
      return list.map((r) => line(who(ps.get(idOf(r.patient_id))), r.status, inr(r.total_amount), (r.items || []).map((i) => i.label || inr(i.amount)).join(', '), when(r.created_at)))
    },
  },
  {
    key: 'users',
    label: 'User accounts',
    roles: ADMIN,
    model: User,
    group: 'role',
    words: ['user', 'account', 'staff', 'login', 'verified', 'navigator'],
    scope: () => ({}),
    sort: { role: 1, full_name: 1 },
    dateField: 'created_at',
    fields: 'full_name email role is_active email_verified created_at',
    async rows(list) {
      return list.map((u) => line(u.full_name, u.email, u.role, u.is_active === false ? 'inactive' : 'active', u.email_verified ? 'verified' : 'unverified'))
    },
  },
]

const MODULE_BY_KEY = new Map(MODULES.map((m) => [m.key, m]))

const PAGE_MODULES = [
  ['/app/patients', ['patients']],
  ['/app/doctors', ['doctors']],
  ['/app/appointments', ['appointments']],
  ['/app/doctor-dashboard', ['appointments', 'patients', 'symptom_forms']],
  ['/app/payments', ['payments']],
  ['/app/prescriptions', ['prescriptions']],
  ['/app/health-interviews', ['symptom_forms', 'specialist_recommendations', 'lifestyle_analyses']],
  ['/app/reports', ['lab_reports']],
  ['/app/pharmacy', ['medicines', 'pharmacy_orders', 'stock_requests']],
  ['/app/follow-ups', ['reminders']],
  ['/app/notifications', ['notifications']],
  ['/app/contact-enquiries', ['contact_enquiries']],
  ['/app/guest-bookings', ['guest_bookings']],
]

function modulesIn(t) {
  const keys = MODULES.filter((m) => has(t, m.words)).map((m) => m.key)
  const set = new Set(keys)
  // Narrow overlapping matches.
  if (set.has('stock_requests') && !/stock|restock|medicine|approv|reject/.test(t)) set.delete('stock_requests')
  if (set.has('stock_requests') && /stock request|restock request/.test(t)) set.delete('medicines')
  if (set.has('guest_bookings')) set.delete('appointments')
  if (set.has('payments') && /feedback/.test(t) && !/pay|paid|bill|\bfees?\b|invoice/.test(t)) set.delete('payments')
  if (set.has('payments') && /\b(doctor|consultation|visit) fees?\b/.test(t)) {
    set.delete('doctors')
    set.delete('appointments')
  }
  if (set.has('payments') && /\b(medicine|pharmacy|prescription) (fees?|bills?|payments?)\b/.test(t)) {
    set.delete('medicines')
    set.delete('prescriptions')
    set.delete('pharmacy_orders')
  }
  if (set.has('medicines') && set.has('prescriptions') && /\b(stock|inventory|sku|reorder)\b/.test(t) && !/prescri|\brx/.test(t)) {
    set.delete('prescriptions')
  }
  if (set.has('reminders') && /medicine remind|remind.*medicine/.test(t)) {
    set.delete('medicines')
    set.delete('prescriptions')
  }
  if (set.has('lab_reports') && /care report/.test(t)) set.delete('lab_reports')
  if (set.has('users') && !/\b(users?|accounts?|staff|logins?|verified|navigators?)\b/.test(t)) set.delete('users')
  if (set.has('payments') && !/pay|paid|bill|fee|invoice|revenue|income|earning|balance|outstanding|upi|cash|razorpay|transaction|collect|money|refund|भुगतान|फीस|बिल|கட்டணம்|பணம்|செலுத்த/.test(t)) {
    if (set.size > 1) set.delete('payments')
  }
  if (set.has('pharmacy_orders') && !/order|pharmacy|dispens|fulfil|pick ?up|ready to give|given/.test(t)) set.delete('pharmacy_orders')
  if (set.has('pharmacy_orders') && /\bin order to\b/.test(t)) set.delete('pharmacy_orders')
  if (set.has('referrals') && !/refer|suggest another|second opinion|another doctor/.test(t)) set.delete('referrals')
  if (set.has('contact_enquiries') && !/enquir|inquir|feedback|\bleads?\b|पूछताछ|விசாரணை/.test(t) && set.size > 1) set.delete('contact_enquiries')
  if (set.has('symptom_forms') && has(t, ['lifestyle', 'care agent'])) {
    set.add('lifestyle_analyses')
    set.add('specialist_recommendations')
  }
  if (set.has('symptom_forms')) {
    set.add('specialist_recommendations')
  }
  if (set.has('assignments')) set.add('patients')
  return [...set]
}

/* ---------- loading ---------- */

async function breakdown(mod, filter) {
  const field = mod.group || 'status'
  const groups = await mod.model.aggregate([
    { $match: filter },
    { $group: { _id: `$${field}`, n: { $sum: 1 }, ...(mod.amount ? { amt: { $sum: `$${mod.amount}` } } : {}) } },
  ])
  const total = groups.reduce((a, g) => a + g.n, 0)
  if (!total) return { total: 0, text: '0' }
  const parts = groups
    .sort((a, b) => b.n - a.n)
    .map((g) => `${mod.groupLabel ? mod.groupLabel(g._id) : g._id} ${g.n}${mod.amount ? ` (${inr(g.amt)})` : ''}`)
  return { total, text: `${total} total: ${parts.join(', ')}` }
}

const inflight = new Map()
async function cached(key, ttl, fn) {
  const hit = cacheGet(key)
  if (hit) return hit
  if (inflight.has(key)) return inflight.get(key)
  const p = fn().then((v) => cacheSet(key, v, ttl)).finally(() => inflight.delete(key))
  inflight.set(key, p)
  return p
}

async function directory() {
  return cached('assistant:directory', 15000, async () => {
    const [patients, doctors, medicines] = await Promise.all([
      Patient.find().select('patient_code full_name email phone').limit(2000).lean(),
      Doctor.find().select('doctor_code full_name department specialization is_active').limit(500).lean(),
      PharmacyMedicine.find().select('sku name').limit(2000).lean(),
    ])
    return { patients, doctors, medicines }
  })
}

async function loadModule(mod, s, base, q, { limit, detail, filtered }) {
  const filters = [base]
  const applied = []
  if (filtered) {
    const codes = mod.code ? q.codes[mod.code[0]] : null
    const linked = !codes && q.linked?.[mod.key]
    if (linked) {
      filters.push(linked.filter)
      applied.push(linked.label)
    } else if (codes) {
      filters.push({ [mod.code[1]]: { $in: codes } })
      applied.push(codes.join(', '))
    } else {
      if (mod.patientField && q.patients.length) {
        filters.push({ [mod.patientField]: { $in: q.patients.map((p) => p._id) } })
        applied.push(q.patients.map(who).join(', '))
      }
      if (q.doctors.length && (mod.doctorField || mod.doctorFilter)) {
        const ids = q.doctors.map((d) => d._id)
        filters.push(mod.doctorFilter ? mod.doctorFilter(ids) : { [mod.doctorField]: { $in: ids } })
        applied.push(q.doctors.map(doc).join(', '))
      }
      if (mod.key === 'doctors' && q.department && !q.doctors.length) {
        filters.push({ $or: [{ department: q.department }, { specialization: q.department }] })
        applied.push(q.department)
      }
      if (mod.medicineFilter && q.medicines.length) {
        filters.push(mod.medicineFilter(q.medicines))
        applied.push(q.medicines.join(', '))
      }
      const status = statusIn(mod.key, q.t)
      if (status) {
        filters.push({ status })
        applied.push(`status ${status}`)
      }
      const extra = mod.extraFilter?.(q.t)
      if (extra && Object.keys(extra).length) {
        filters.push(extra)
        applied.push(describeExtra(extra))
      }
      if (q.range && !['patients', 'doctors', 'medicines', 'users'].includes(mod.key)) {
        const span = { $gte: q.range.from, $lt: q.range.to }
        filters.push(
          mod.key === 'payments'
            ? { $or: [{ paid_at: span }, { paid_at: null, created_at: span }] }
            : { [mod.dateField]: span },
        )
        applied.push(q.range.label)
      }
      if (q.upcoming && ['appointments', 'reminders'].includes(mod.key) && !q.range) {
        filters.push({ [mod.dateField]: { $gte: new Date() } })
        applied.push('upcoming')
      }
    }
  }
  const filter = and(...filters)
  const sort = q.upcoming && filtered && ['appointments', 'reminders'].includes(mod.key) ? { [mod.dateField]: 1 } : mod.sort
  const [stats, list] = await Promise.all([
    breakdown(mod, filter),
    mod.model.find(filter).select(mod.fields).sort(sort).limit(limit).lean(),
  ])
  const rows = list.length ? await mod.rows(list, detail, s) : []
  return {
    label: mod.label,
    ...(applied.length ? { filter: applied.join(' + ') } : {}),
    summary: stats.text,
    total: stats.total,
    showing: rows.length,
    rows,
  }
}

/** Resolve cross-module lookups such as "payment for RX-…". */
async function linkedFilters(codes, bases, focus) {
  const out = {}
  if (codes.RX && bases.prescriptions) {
    const rx = await Prescription.find(and(bases.prescriptions, { prescription_number: { $in: codes.RX } })).select('_id').lean()
    const ids = rx.map((r) => r._id)
    const label = codes.RX.join(', ')
    out.pharmacy_orders = { label, filter: { prescription_id: { $in: ids } } }
    out.reminders = { label, filter: { prescription_id: { $in: ids } } }
    if (focus.includes('payments')) {
      const orders = await PharmacyOrder.find({ prescription_id: { $in: ids } }).select('_id').lean()
      out.payments = { label, filter: { pharmacy_order_id: { $in: orders.map((o) => o._id) } } }
    }
  }
  if (codes.APPT && bases.appointments) {
    const appts = await Appointment.find(and(bases.appointments, { appointment_number: { $in: codes.APPT } })).select('_id').lean()
    const ids = appts.map((a) => a._id)
    const label = codes.APPT.join(', ')
    out.payments = { label, filter: { appointment_id: { $in: ids } } }
    out.prescriptions = { label, filter: { appointment_id: { $in: ids } } }
    out.reminders = { label, filter: { appointment_id: { $in: ids } } }
  }
  if (codes.PO && bases.pharmacy_orders) {
    const orders = await PharmacyOrder.find(and(bases.pharmacy_orders, { order_number: { $in: codes.PO } })).select('_id prescription_id').lean()
    const label = codes.PO.join(', ')
    out.payments = { label, filter: { pharmacy_order_id: { $in: orders.map((o) => o._id) } } }
    out.prescriptions = { label, filter: { _id: { $in: orders.map((o) => o.prescription_id).filter(Boolean) } } }
  }
  if (codes.PAY && bases.payments) {
    const pays = await Payment.find(and(bases.payments, { payment_number: { $in: codes.PAY } })).select('appointment_id pharmacy_order_id').lean()
    const label = codes.PAY.join(', ')
    out.appointments = { label, filter: { _id: { $in: pays.map((p) => p.appointment_id).filter(Boolean) } } }
    out.pharmacy_orders = { label, filter: { _id: { $in: pays.map((p) => p.pharmacy_order_id).filter(Boolean) } } }
    out.payment_audit = { label, filter: { payment_number: { $in: codes.PAY } } }
  }
  return out
}

function describeExtra(f) {
  if (f.$expr) return 'low stock'
  if (f.stock_qty) return 'out of stock'
  if (f.is_read === false) return 'unread'
  return Object.entries(f)
    .map(([k, v]) => (k === 'appointment_id' ? 'doctor fee' : k === 'pharmacy_order_id' ? 'medicine fee' : `${k} ${v}`))
    .join(', ')
}

/* ---------- hospital / public ---------- */

export async function hospitalInfo(lang = 'en') {
  const { content: c = {} } = await getPublicSiteContent(lang)
  const arr = (v) => (Array.isArray(v) ? v : [])
  return {
    name: c.footer?.brand || c.about?.title,
    summary: c.home?.lead,
    contact: {
      address: c.contactInfo?.address,
      phone: c.contactInfo?.phone,
      email: c.contactInfo?.email,
      emergency: c.contactInfo?.emergency || c.emergency?.phone,
      hours: arr(c.contactInfo?.hours).map((h) => `${h.day}: ${h.time}`),
      location: c.contact?.mapText,
    },
    today_at_hospital: arr(c.home?.todayItems),
    highlights: arr(c.stats).map((x) => `${x.value} ${x.label}`),
    departments: arr(c.departments).map((d) => `${d.name}: ${d.summary}`),
    services: arr(c.hospitalServices).map((x) => `${x.title}: ${x.description}`),
    emergency_services: c.services?.emergencyText,
    diagnostics: c.services?.diagnosticsText,
    billing: c.services?.billingText,
    about: c.about?.lead,
    mission: c.about?.missionText,
    vision: c.about?.visionText,
    values: arr(c.hospitalValues).map((v) => `${v.title}: ${v.text}`),
    facilities: arr(c.about?.facilities),
    how_it_works: arr(c.careFlowSteps).map((x) => `${x.step}. ${x.title}: ${x.text}`),
    guest_booking: [c.guestBook?.lead, c.guestBook?.successLead, c.guestBook?.telemedicineNote].filter(Boolean).join(' '),
    developed_by: c.footer?.developedBy,
  }
}

export async function publicDoctors() {
  return cached('assistant:public-doctors', 30000, async () => {
    const rows = await Doctor.find({ is_active: true })
      .select('full_name department specialization consultation_fee bio working_hours')
      .sort({ department: 1, full_name: 1 })
      .limit(60)
      .lean()
    return rows.map((d) =>
      line(d.full_name, d.department, d.specialization, `consultation fee ${inr(d.consultation_fee)}`, kv('available', hoursText(d.working_hours), 140), kv('about', d.bio, 120)),
    )
  })
}

export async function buildPublicContext(lang = 'en') {
  const [hospital, doctors] = await Promise.all([hospitalInfo(lang), publicDoctors()])
  return {
    role_scope: 'public_visitor',
    website_pages: {
      home: '/',
      about: '/about',
      services: '/services',
      doctors: '/doctors',
      book_visit_without_account: '/book',
      contact_form: '/contact',
      patient_registration: '/register',
      sign_in: '/login',
      forgot_password: '/forgot-password',
    },
    doctors_listed_on_website: doctors.length,
    doctors: doctors.slice(0, 20),
    hospital,
  }
}

/* ---------- extras ---------- */

async function safe(fn) {
  try {
    return await fn()
  } catch (err) {
    if (!err?.status) console.warn('[assistant] section failed', err?.message || err)
    return null
  }
}

async function todayBoard(s) {
  const board = s.isAdmin ? await adminTodayBoard(s.actor) : await staffTodayBoard(s.actor)
  const out = { ...board.cards }
  if (board.low_stock?.length) out.low_stock = board.low_stock.map((m) => `${m.name} ${m.strength || ''}: ${m.stock_qty} (reorder ${m.reorder_level})`)
  if (board.waiting_queue) out.waiting_queue = board.waiting_queue.map((a) => line(a.appointment_number, when(a.scheduled_at), `${a.patient_name} (${a.patient_code || ''})`, a.doctor_name))
  if (board.pharmacy_queue) out.pharmacy_queue = board.pharmacy_queue.map((o) => line(o.order_number, o.status, inr(o.total_amount), `${o.patient_name} (${o.patient_code || ''})`))
  return out
}

async function analytics(s, bases, q) {
  const days = Number(q.t.match(/\b(\d{1,3})\s+days?\b/)?.[1]) || (q.t.includes('month') ? 30 : q.t.includes('week') ? 7 : 14)
  const span = Math.min(90, Math.max(1, days))
  const from = addDays(startOfDay(), -(span - 1))
  const [appts, pays, methods, topMeds, depts] = await Promise.all([
    bases.appointments ? Appointment.countDocuments(and(bases.appointments, { scheduled_at: { $gte: from } })) : null,
    bases.payments
      ? Payment.aggregate([{ $match: and(bases.payments, { status: 'paid', $or: [{ paid_at: { $gte: from } }, { paid_at: null, created_at: { $gte: from } }] }) }, { $group: { _id: null, amt: { $sum: '$amount' }, n: { $sum: 1 } } }])
      : null,
    bases.payments ? Payment.aggregate([{ $match: and(bases.payments, { status: 'paid' }) }, { $group: { _id: '$method', amt: { $sum: '$amount' } } }]) : null,
    bases.prescriptions
      ? Prescription.aggregate([{ $match: bases.prescriptions }, { $unwind: '$items' }, { $group: { _id: '$items.medicine_name', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }])
      : null,
    bases.specialist_recommendations
      ? SpecialistRecommendation.aggregate([{ $match: bases.specialist_recommendations }, { $group: { _id: '$department', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 8 }])
      : null,
  ])
  return {
    period: `last ${span} days`,
    appointments_in_period: appts,
    paid_revenue_in_period: pays ? `${inr(pays[0]?.amt)} from ${pays[0]?.n || 0} payments` : null,
    paid_by_method_all_time: methods?.map((m) => `${m._id} ${inr(m.amt)}`),
    most_prescribed_medicines: topMeds?.map((m) => `${m._id} x${m.n}`),
    most_recommended_departments: depts?.map((d) => `${d._id} x${d.n}`),
  }
}

async function dispense(s, q) {
  const board = await dispenseStatusBoard(s.actor, q.patients.length === 1 ? { patient_id: idOf(q.patients[0]._id) } : {})
  let list = board.by_prescription
  if (s.role === 'doctor') {
    const allowed = new Set(s.patientIds.map(idOf))
    list = list.filter((r) => allowed.has(r.patient_id))
  }
  const counts = { given: 0, partial: 0, not_given: 0 }
  for (const r of list) counts[r.dispense_status] = (counts[r.dispense_status] || 0) + 1
  const onlyOpen = /ready|not given|pending|to give|to dispense/.test(q.t)
  const shown = (onlyOpen ? list.filter((r) => r.dispense_status !== 'given') : list).slice(0, 20)
  return {
    counts,
    rows: shown.map((r) => line(r.prescription_number, `${r.patient_name} (${r.patient_code})`, r.doctor_name, r.dispense_status_label, `${r.given_qty}/${r.prescribed_qty} given`)),
  }
}

async function orderable(s) {
  const { prescriptions } = await listOrderableForPatient(s.actor)
  return prescriptions.slice(0, 10).map((rx) =>
    line(
      rx.prescription_number, rx.doctor_name,
      kv('can order', rx.orderable_items.map((i) => `${i.medicine_name} x${i.quantity} ${inr(i.unit_price)} each${i.in_stock ? '' : ' (out of stock)'}`).join('; '), 300),
      kv('unavailable', rx.unavailable_items.map((i) => i.medicine_name).join(', '), 120),
    ),
  )
}

async function payable(s, q) {
  const { items } = await listPayable(s.actor)
  const only = new Set(q.patients.map((p) => idOf(p._id)))
  const list = only.size ? items.filter((i) => only.has(i.patient_id)) : items
  return {
    count: list.length,
    total: inr(list.reduce((a, i) => a + i.amount, 0)),
    rows: list.slice(0, 20).map((i) => line(i.label, i.bill_label, inr(i.amount), `${i.patient_name} (${i.patient_code})`, day(i.when))),
  }
}

async function slots(s, q) {
  const date = day(q.range?.from || new Date())
  const targets = q.doctors.length ? q.doctors : s.doctor ? [s.doctor] : []
  if (!targets.length) return null
  const out = await Promise.all(
    targets.slice(0, 3).map(async (d) => {
      const r = await safe(() => getSlots(s.actor, idOf(d._id), date))
      if (!r) return null
      const free = r.slots.filter((x) => x.available).map((x) => x.label)
      return `${d.full_name} on ${date}: ${free.length ? free.join(', ') : r.message || 'no free slots'}`
    }),
  )
  return out.filter(Boolean)
}

async function journey(patients) {
  return Promise.all(
    patients.slice(0, 3).map(async (p) => {
      const c = await careProgressForPatient(p._id)
      return `${who(p)}: ${c.percent}% — ${c.steps.map((x) => `${x.label} ${x.done ? 'done' : 'not yet'}`).join(', ')}`
    }),
  )
}

async function systemStatus(s) {
  const r = await integrationStatus(s.actor)
  return {
    summary: `${r.summary.checks_ok}/${r.summary.checks_total} checks ok`,
    failed: r.checks.filter((c) => !c.ok).map((c) => `${c.label}: ${c.detail}`),
    ai_providers: r.checks.find((c) => c.key === '23_gemini')?.detail,
  }
}

/* ---------- main ---------- */

export async function buildAssistantContext(actor, message, { history = [], pathname = '', lang = 'en' } = {}) {
  const s = await buildScope(actor)
  if (s.role === 'patient' && !s.patient) return { role_scope: 'patient', error: 'No patient profile linked to this login.' }
  if (s.role === 'doctor' && !s.doctor) return { role_scope: 'doctor', error: 'No doctor profile linked to this login.' }

  const t = normalizeQuery(message)
  const codes = codesIn(message)
  const allowed = MODULES.filter((m) => m.roles.includes(s.role))
  const allowedKeys = new Set(allowed.map((m) => m.key))

  if (s.role === 'patient') {
    const other = (codes.PAT || []).find((c) => c !== String(s.patient.patient_code).toUpperCase())
    if (other) {
      return { role_scope: 'patient_self_only', access_denied: `You can only ask about your own care records (${s.patient.patient_code}), not other patients.` }
    }
    if (/\b(stock|inventory|sku|warehouse)\b/.test(t) && !/\b(my|order)\b/.test(t)) {
      return { role_scope: 'patient_self_only', access_denied: 'Medicine stock and full inventory are for clinic staff. You can ask about your own prescriptions and the medicines you can order.' }
    }
  }

  const dir = await directory()
  const allowedPatients = s.patientIds ? new Set(s.patientIds.map(idOf)) : null
  const visiblePatients = allowedPatients ? dir.patients.filter((p) => allowedPatients.has(idOf(p._id))) : dir.patients

  const findPatients = (text, codeList) => {
    if (codeList?.length) return visiblePatients.filter((p) => codeList.includes(String(p.patient_code).toUpperCase()))
    if (s.role === 'patient') return []
    const byContact = visiblePatients.filter((p) => (p.email && text.includes(p.email.toLowerCase())) || (p.phone && p.phone.length >= 7 && text.includes(p.phone)))
    return byContact.length ? byContact : matchNames(text, visiblePatients)
  }

  let patients = findPatients(t, codes.PAT)
  if (codes.PAT?.length && !patients.length && s.role === 'doctor') {
    return { role_scope: 'doctor_assigned_patients_only', access_denied: 'That patient is not assigned to you. You can only view your assigned patients.' }
  }
  if (s.role === 'doctor' && !patients.length && /\bpatient\b/.test(t)) {
    const outside = matchNames(t, dir.patients.filter((p) => !allowedPatients.has(idOf(p._id))))
    if (outside.some((p) => nameHit(t, p.full_name) === 2)) {
      return { role_scope: 'doctor_assigned_patients_only', access_denied: 'That patient is not assigned to you. You can only view your assigned patients.' }
    }
  }

  let doctors = codes.DOC?.length
    ? dir.doctors.filter((d) => codes.DOC.includes(String(d.doctor_code).toUpperCase()))
    : matchNames(t, dir.doctors.filter((d) => {
        const bare = String(d.full_name || '').toLowerCase().replace(/^dr\.?\s+/, '').trim()
        return bare !== String(d.department || '').toLowerCase() || t.includes(`dr ${bare}`) || t.includes(`dr. ${bare}`)
      }))
  if (s.role === 'doctor') doctors = doctors.filter((d) => idOf(d._id) !== idOf(s.doctor._id))
  // A shared first name should not silently filter by both a patient and a doctor.
  if (patients.length && doctors.length && !codes.PAT && !codes.DOC) {
    const pBest = Math.max(...patients.map((p) => nameHit(t, p.full_name)))
    const dBest = Math.max(...doctors.map((d) => nameHit(t, d.full_name)))
    if (/\b(dr|doctor)\b/.test(t) && !/\bpatient\b/.test(t)) patients = []
    else if (/\bpatient\b/.test(t) && !/\b(dr|doctor)\b/.test(t)) doctors = []
    else if (pBest > dBest) doctors = []
    else if (dBest > pBest) patients = []
  }

  const medicines = s.role === 'patient'
    ? []
    : dir.medicines
        .filter((m) => {
          const n = String(m.name || '').toLowerCase().trim()
          return n.length >= 4 && new RegExp(`(^|[^a-z0-9])${escapeRx(n)}($|[^a-z0-9])`).test(t)
        })
        .map((m) => m.name)
        .slice(0, 5)
  const department = dir.doctors
    .flatMap((d) => [d.department, d.specialization])
    .find((d) => d && d.length >= 3 && new RegExp(`(^|[^a-z])${escapeRx(d.toLowerCase())}($|[^a-z])`).test(t)) || null

  const q = {
    t,
    codes,
    patients,
    doctors,
    medicines,
    department,
    range: dateRangeIn(t),
    upcoming: /\b(upcoming|next visit|next appointment|next reminder)\b/.test(t),
  }

  let requested = modulesIn(t)
  if (/\b(hospital|clinic)\b/.test(t) && !/\bpatients?\b/.test(t)) requested = requested.filter((k) => k !== 'patients')
  if (/\b(hospital|clinic)\b/.test(t) && /\bcontact\b/.test(t) && !/enquir|inquir/.test(t)) {
    requested = requested.filter((k) => k !== 'contact_enquiries')
  }
  for (const prefix of Object.keys(codes)) {
    const key = CODE_MODULE[prefix]
    if (key && !requested.includes(key)) requested.unshift(key)
  }
  if (codes.RX) requested.push('pharmacy_orders', 'payments')
  if (codes.APPT) requested.push('payments', 'prescriptions')
  if (codes.PO) requested.push('payments', 'prescriptions')
  if (codes.PAY) requested.push('appointments', 'pharmacy_orders')
  if (medicines.length && !requested.some((k) => ['medicines', 'prescriptions', 'pharmacy_orders'].includes(k))) requested.push('medicines')
  if (doctors.length && !requested.length) requested.push('doctors')
  if (department && !requested.length) requested.push('doctors')

  const wantsOverview = /\b(overview|everything|all data|entire|whole|summary|summarize|snapshot|dashboard|how is|status of (the )?(clinic|hospital)|what data)\b/.test(t)
  const wantsToday = /today'?s? board|dashboard|attention|bottleneck|queue|what('s| is) (going on|happening)|आज का/.test(t)
  const wantsAnalytics = /analytic|trend|statistic|stats|chart|metric|insight|most (prescribed|common|used)|top medicine|performance|revenue/.test(t)
  const wantsJourney = /journey|progress|care report|timeline|next step|what next|what should i do/.test(t)
  const wantsHospital = /\b(hospital|clinic address|location|where is|emergency|opd|opening|hours|timing|facilit|services?|mission|vision|website|telemedicine|ambulance)\b/.test(t)
  const wantsSystem = /system status|integration|health check|server|database|api status|llm|gemini|groq/.test(t)
  const wantsAiLab = /scoreboard|ai lab|routing eval|golden case|evaluation/.test(t)
  const wantsDispense = /dispens|ready to give|to give|given|not given|partial/.test(t)
  const wantsSlots = /\b(slots?|free time|availab)/.test(t) && (doctors.length > 0 || s.role === 'doctor')
  const wantsOrderable = s.role === 'patient' && /order|pharmacy|buy|purchase|medicine/.test(t)

  const anyExtra = wantsToday || wantsAnalytics || wantsJourney || wantsHospital || wantsSystem || wantsAiLab || wantsDispense || wantsSlots || wantsOrderable

  // Follow-up questions inherit the previous topic.
  if (!requested.length && !anyExtra && !wantsOverview && !patients.length) {
    const prev = [...history].reverse().find((h) => h.role !== 'assistant' && h.content)
    if (prev) {
      const pt = normalizeQuery(prev.content)
      requested = modulesIn(pt)
      const prevCodes = codesIn(prev.content)
      for (const prefix of Object.keys(prevCodes)) if (CODE_MODULE[prefix]) requested.push(CODE_MODULE[prefix])
      if (!patients.length) q.patients = findPatients(pt, prevCodes.PAT)
      if (!doctors.length && s.role !== 'doctor') q.doctors = matchNames(pt, dir.doctors)
    }
  }

  const unavailable = [...new Set(requested)].filter((k) => !allowedKeys.has(k))
  let focus = [...new Set(requested)].filter((k) => allowedKeys.has(k))

  // "payments of patient X" should focus on payments; the patient is the filter.
  if (q.patients.length && focus.length > 1 && focus.includes('patients') && !/profile|details|address|blood|allerg|history/.test(t)) {
    focus = focus.filter((k) => k !== 'patients')
  }
  if (q.doctors.length && focus.length > 1 && focus.includes('doctors')) {
    focus = focus.filter((k) => k !== 'doctors')
  }

  let broad = false
  if (q.patients.length && s.role !== 'patient' && (!focus.length || (focus.length === 1 && focus[0] === 'patients'))) {
    focus = ['patients', ...allowed.filter((m) => m.patientField && m.key !== 'patients' && !['payment_audit', 'payment_checkouts'].includes(m.key)).map((m) => m.key)]
    broad = true
  } else if (wantsOverview && (!focus.length || /\b(everything|all data|entire|whole)\b/.test(t))) {
    focus = [...new Set([...focus, ...allowed.map((m) => m.key)])]
    broad = true
  } else if (!focus.length && !anyExtra) {
    const page = PAGE_MODULES.find(([p]) => pathname.startsWith(p))
    const pageKeys = (page?.[1] || []).filter((k) => allowedKeys.has(k))
    if (pageKeys.length && !unavailable.length) focus = pageKeys
    else if (!unavailable.length) {
      focus = allowed.map((m) => m.key)
      broad = true
    }
  }
  if (wantsToday && !focus.length) {
    focus = ['appointments', 'payments', 'medicines', 'contact_enquiries', 'guest_bookings'].filter((k) => allowedKeys.has(k))
    q.range = null
  }
  if (wantsJourney && !focus.length) {
    focus = ['symptom_forms', 'appointments', 'prescriptions', 'payments', 'lab_reports', 'reminders'].filter((k) => allowedKeys.has(k))
    broad = true
  }
  if (wantsDispense && allowedKeys.has('prescriptions') && !focus.includes('prescriptions') && s.role === 'patient') focus.push('prescriptions')

  const scopeEntries = await Promise.all(allowed.map(async (m) => [m.key, await m.scope(s)]))
  const bases = Object.fromEntries(scopeEntries)
  q.linked = await linkedFilters(codes, bases, focus)

  const perModule = broad ? 4 : focus.length <= 1 ? 40 : focus.length === 2 ? 22 : focus.length <= 4 ? 12 : 6
  const detail = !broad && focus.length <= 3

  const overviewP = cached(`assistant:overview:${idOf(actor._id)}`, 15000, async () => {
    const entries = await Promise.all(
      allowed.map(async (m) => {
        const b = await breakdown(m, bases[m.key])
        let text = b.text
        if (m.key === 'medicines' && b.total) {
          const low = await PharmacyMedicine.countDocuments(and(bases.medicines, { is_active: true, $expr: { $lte: ['$stock_qty', '$reorder_level'] } }))
          text += `, low stock ${low}`
        }
        return [m.key, text]
      }),
    )
    return Object.fromEntries(entries)
  })

  const journeyPatients = s.role === 'patient' ? [s.patient] : q.patients
  const paymentStatus = statusIn('payments', t)
  const extras = {
    today_board: (wantsToday || wantsOverview) && s.role !== 'patient' ? () => todayBoard(s) : null,
    analytics: wantsAnalytics && s.role !== 'medical' ? () => analytics(s, bases, q) : null,
    care_journey: journeyPatients.length && (wantsJourney || broad) ? () => journey(journeyPatients) : null,
    next_step: wantsJourney || wantsToday || wantsOverview ? async () => {
      const r = await nextStepForUser(actor, { pathname })
      return r.next_step ? `${r.next_step.title}: ${r.next_step.hint} (${r.next_step.to})` : null
    } : null,
    dispense_status: wantsDispense && s.role !== 'patient' ? () => dispense(s, q) : null,
    medicines_you_can_order: wantsOrderable ? () => orderable(s) : null,
    unpaid_bills: focus.includes('payments') && !broad && s.role !== 'medical' && paymentStatus !== 'paid' && paymentStatus !== 'failed' && !codes.PAY && !q.linked.payments
      ? () => payable(s, q) : null,
    free_slots: wantsSlots ? () => slots(s, q) : null,
    hospital: wantsHospital ? () => hospitalInfo(lang) : null,
    system_status: wantsSystem && s.isAdmin ? () => systemStatus(s) : null,
    ai_scoreboard_cases: wantsAiLab && (s.isAdmin || s.role === 'doctor')
      ? async () => goldenCases().map((c) => `${c.symptoms} → ${c.gold_department} (${c.gold_priority})`)
      : null,
  }

  const [overview, loaded, extraLoaded] = await Promise.all([
    overviewP,
    Promise.all(
      focus.map(async (key) => {
        const mod = MODULE_BY_KEY.get(key)
        const withDetail = detail || (key === 'patients' && q.patients.length > 0)
        const res = await safe(() => loadModule(mod, s, bases[key], q, { limit: perModule, detail: withDetail, filtered: true }))
        return [key, res]
      }),
    ),
    Promise.all(Object.entries(extras).filter(([, fn]) => fn).map(async ([k, fn]) => [k, await safe(fn)])),
  ])

  const ctx = {
    role_scope: {
      admin: 'admin_full_access',
      navigator: 'admin_full_access',
      doctor: 'doctor_assigned_patients_only',
      patient: 'patient_self_only',
      medical: 'medical_pharmacy_desk',
    }[s.role],
    today: day(new Date()),
    signed_in_as: `${actor.full_name} (${s.role})${s.patient ? ` ${s.patient.patient_code}` : ''}${s.doctor ? ` ${s.doctor.doctor_code} ${s.doctor.department}` : ''}`,
    overview_of_all_your_data: overview,
  }
  if (codes.PAT?.length && !patients.length) ctx.note = `No patient found for ${codes.PAT.join(', ')}.`
  const blocked = unavailable.filter((k) => !(s.role === 'patient' && k === 'medicines'))
  if (blocked.length && !focus.length) {
    ctx.not_available_for_your_role = blocked.map((k) => MODULE_BY_KEY.get(k).label)
  }

  for (const [k, v] of extraLoaded) if (v) ctx[k] = v
  for (const [k, v] of loaded) {
    if (!v) continue
    if (broad && !v.total) continue
    if (!v.total && q.linked[k] && !modulesIn(t).includes(k)) continue
    ctx[k] = v
  }
  return ctx
}

/** Serialize context within a character budget by trimming the longest row lists. */
export function serializeContext(ctx, budget = 11000) {
  const copy = JSON.parse(JSON.stringify(ctx))
  const lists = () =>
    Object.values(copy).filter((v) => v && Array.isArray(v.rows) && v.rows.length > 1)
  let out = JSON.stringify(copy)
  while (out.length > budget) {
    const candidates = lists()
    if (!candidates.length) break
    candidates.sort((a, b) => JSON.stringify(b.rows).length - JSON.stringify(a.rows).length)
    const target = candidates[0]
    const drop = Math.max(1, Math.floor(target.rows.length / 6))
    target.rows.splice(target.rows.length - drop, drop)
    if ('showing' in target) target.showing = target.rows.length
    out = JSON.stringify(copy)
  }
  return out.length > budget ? out.slice(0, budget) : out
}

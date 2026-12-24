import crypto from 'crypto'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Appointment } from '../models/Appointment.js'
import { Doctor } from '../models/Doctor.js'
import { DoctorReferral } from '../models/DoctorReferral.js'
import { MedicalReport } from '../models/MedicalReport.js'
import { Patient } from '../models/Patient.js'
import { canAccessPatient, doctorAccessiblePatientIds } from './patientService.js'
import { doctorHasIncomingReferral } from './referralService.js'
import {
  extractDocumentContent,
  notifyCareDocumentStakeholders,
  parseLabItems,
  summarizeExtracted,
} from './documentExtractService.js'
import { applyPatientIdScope } from '../utils/scopeFilters.js'
import { matchReportToPayment } from './paymentMatchService.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_DIR = path.resolve(__dirname, '../../storage/reports')
const MAX_BYTES = 8 * 1024 * 1024
export const REPORT_ALLOWED_EXT = [
  'txt',
  'md',
  'csv',
  'pdf',
  'log',
  'jpg',
  'jpeg',
  'png',
  'webp',
  'gif',
  'bmp',
  'tif',
  'tiff',
]

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function mapRow(row, patient = null, full = false, extra = {}) {
  const data = {
    id: row._id.toString(),
    patient_id: row.patient_id.toString(),
    patient_name: patient?.full_name || null,
    patient_code: patient?.patient_code || null,
    patient_user_id: patient?.user_id ? patient.user_id.toString() : null,
    uploaded_by_user_id: row.uploaded_by_user_id ? row.uploaded_by_user_id.toString() : null,
    title: row.title,
    file_name: row.file_name,
    mime_type: row.mime_type,
    status: row.status,
    summary_text: row.summary_text,
    summary_source: row.summary_source,
    extraction_source: row.extraction_source || 'none',
    lab_items_count: (row.lab_items || []).length,
    unavailable_tests_count: (row.unavailable_tests || []).length,
    created_at: row.created_at,
    updated_at: row.updated_at,
    is_image: /\.(jpe?g|png|webp|gif|bmp|tiff?)$/i.test(row.file_name || ''),
    matched_payment_id: row.matched_payment_id ? row.matched_payment_id.toString() : null,
    detected_amount: row.detected_amount ?? null,
    ...extra,
  }
  if (full) {
    data.extracted_text = row.extracted_text
    data.stored_path = row.stored_path
    data.lab_items = row.lab_items || []
    data.unavailable_tests = row.unavailable_tests || []
  }
  return data
}

/**
 * Referred doctors see all prior reports for the patient.
 * Otherwise only reports from their own care window.
 */
async function doctorMayViewReport(actor, reportRow) {
  const patient = await Patient.findById(reportRow.patient_id)
  if (!patient || !(await canAccessPatient(actor, patient))) return false

  const me = await Doctor.findOne({ user_id: actor._id })
  if (!me) return false

  if (await doctorHasIncomingReferral(me._id, reportRow.patient_id)) return true

  if (reportRow.uploaded_by_user_id && String(reportRow.uploaded_by_user_id) === String(actor._id)) {
    return true
  }

  const firstVisit = await Appointment.findOne({
    doctor_id: me._id,
    patient_id: reportRow.patient_id,
  }).sort({ scheduled_at: 1 })

  if (!firstVisit) return false
  return new Date(reportRow.created_at) >= new Date(firstVisit.scheduled_at)
}

async function canAccessReport(actor, reportMappedOrRow) {
  if (['admin', 'navigator'].includes(actor.role)) return true
  if (actor.role === 'patient') {
    const uid = reportMappedOrRow.patient_user_id
    return uid && String(uid) === String(actor._id)
  }
  if (actor.role === 'doctor') {
    const id = reportMappedOrRow.id || reportMappedOrRow._id
    const row = reportMappedOrRow.file_name
      ? reportMappedOrRow
      : await MedicalReport.findById(id)
    if (!row) return false
    return doctorMayViewReport(actor, row)
  }
  return false
}

export async function listReports(actor, query = {}) {
  const page = Math.max(1, Number(query.page) || 1)
  const perPage = Math.min(50, Math.max(5, Number(query.per_page || query.perPage) || 10))
  const filter = {}

  if (actor.role === 'patient') {
    await applyPatientIdScope(actor, filter, query.patient_id)
  } else if (actor.role === 'doctor') {
    const ids = await doctorAccessiblePatientIds(actor._id)
    filter.patient_id = { $in: ids }
    await applyPatientIdScope(actor, filter, query.patient_id)
  } else if (actor.role === 'medical') {
    throw httpError('Forbidden', 403)
  } else {
    await applyPatientIdScope(actor, filter, query.patient_id)
  }

  const allRows = await MedicalReport.find(filter).sort({ created_at: -1 }).limit(500).lean()
  const patientIds = [...new Set(allRows.map((row) => row.patient_id.toString()))]
  const patients = patientIds.length
    ? await Patient.find({ _id: { $in: patientIds } }).lean()
    : []
  const patientMap = new Map(patients.map((patient) => [patient._id.toString(), patient]))

  let referredPatients = new Set()
  let visibleRows = allRows
  if (actor.role === 'doctor') {
    const me = await Doctor.findOne({ user_id: actor._id }).select('_id').lean()
    const accessible = new Set(
      (await doctorAccessiblePatientIds(actor._id)).map((id) => id.toString()),
    )
    const referrals = me
      ? await DoctorReferral.find({
          to_doctor_id: me._id,
          patient_id: { $in: patientIds },
          status: { $in: ['suggested', 'booked'] },
        })
          .select('patient_id')
          .lean()
      : []
    referredPatients = new Set(referrals.map((row) => row.patient_id.toString()))
    const firstVisits = me
      ? await Appointment.aggregate([
          { $match: { doctor_id: me._id, patient_id: { $in: allRows.map((row) => row.patient_id) } } },
          { $sort: { scheduled_at: 1 } },
          { $group: { _id: '$patient_id', scheduled_at: { $first: '$scheduled_at' } } },
        ])
      : []
    const firstVisitMap = new Map(
      firstVisits.map((row) => [row._id.toString(), row.scheduled_at]),
    )

    visibleRows = allRows.filter((row) => {
      const patientId = row.patient_id.toString()
      const patient = patientMap.get(patientId)
      if (!patient || !me) return false
      if (!accessible.has(patientId)) return false
      if (referredPatients.has(patientId)) return true
      if (row.uploaded_by_user_id && String(row.uploaded_by_user_id) === String(actor._id)) return true
      const firstVisit = firstVisitMap.get(patientId)
      if (!firstVisit) return false
      return new Date(row.created_at) >= new Date(firstVisit)
    })
  }

  const visible = visibleRows.map((row) =>
    mapRow(row, patientMap.get(row.patient_id.toString()) || null, false, {
      prior_visible_via_referral: referredPatients.has(row.patient_id.toString()),
    }),
  )

  const total = visible.length
  const start = (page - 1) * perPage
  const items = visible.slice(start, start + perPage)

  return {
    items,
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage) || 1),
    },
    allowed_extensions: REPORT_ALLOWED_EXT,
    access_note:
      actor.role === 'doctor'
        ? 'Prior doctors’ lab reports appear only if that patient was referred to you.'
        : null,
    disclaimer: DISCLAIMER,
  }
}

export async function findReport(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await MedicalReport.findById(id)
  if (!row) return null
  const patient = await Patient.findById(row.patient_id)
  const report = mapRow(row, patient, true)
  if (!(await canAccessReport(actor, row))) throw httpError('Forbidden', 403)
  report.disclaimer = DISCLAIMER
  return report
}

export async function uploadReport(actor, fields, file) {
  if (!['admin', 'navigator', 'doctor', 'patient'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }

  let patientId = String(fields.patient_id || '').trim()
  if (actor.role === 'patient') {
    const mine = await Patient.findOne({ user_id: actor._id })
    if (!mine) throw httpError('No patient profile linked', 404)
    patientId = mine._id.toString()
  }
  if (!mongoose.isValidObjectId(patientId)) {
    throw httpError('Validation failed', 422, { patient_id: 'Patient is required.' })
  }
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)

  if (!file) throw httpError('Validation failed', 422, { file: 'A report file is required.' })
  if (!file.size || file.size > MAX_BYTES) {
    throw httpError('Validation failed', 422, { file: 'File must be between 1 byte and 8MB.' })
  }

  const original = file.originalname || 'report.txt'
  const ext = path.extname(original).replace('.', '').toLowerCase()
  if (!REPORT_ALLOWED_EXT.includes(ext)) {
    throw httpError('Validation failed', 422, {
      file: `Allowed types: ${REPORT_ALLOWED_EXT.join(', ')}`,
    })
  }

  let title = String(fields.title || '').trim()
  if (!title) title = path.basename(original, path.extname(original)) || 'Medical report'

  await fs.mkdir(STORAGE_DIR, { recursive: true })
  const safeName = `report_${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}_${crypto.randomBytes(4).toString('hex')}.${ext}`
  const dest = path.join(STORAGE_DIR, safeName)
  await fs.writeFile(dest, file.buffer)

  const extracted = await extractDocumentContent(dest, ext, file.mimetype, 'lab')
  const labParsed = await parseLabItems(extracted.text)
  const summary = await summarizeExtracted(title, extracted.text, 'lab')
  const relativePath = `storage/reports/${safeName}`

  const row = await MedicalReport.create({
    patient_id: patientId,
    uploaded_by_user_id: actor._id,
    title,
    file_name: original,
    stored_path: relativePath,
    mime_type: file.mimetype || null,
    status: extracted.text ? 'processed' : 'failed',
    extracted_text: extracted.text || null,
    extraction_source: extracted.source || 'none',
    summary_text: summary.text,
    summary_source: summary.source,
    lab_items: labParsed.lab_items || [],
    unavailable_tests: labParsed.unavailable_tests || [],
  })

  const paymentMatch = await matchReportToPayment(patientId, extracted.text)
  if (paymentMatch) {
    await MedicalReport.findByIdAndUpdate(row._id, {
      matched_payment_id: paymentMatch.payment_id,
      detected_amount: paymentMatch.detected_amount,
    })
  }

  try {
    await notifyCareDocumentStakeholders({
      patient,
      title,
      kind: 'lab',
      ctaUrl: '/app/reports',
    })
  } catch {
    /* best-effort */
  }

  return findReport(row._id.toString(), actor)
}

export async function resummarizeReport(id, actor) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const report = await findReport(id, actor)
  if (!report) throw httpError('Report not found', 404)
  if (!report.extracted_text) {
    throw httpError('No extracted text available to summarize', 400)
  }
  const summary = await summarizeExtracted(report.title, report.extracted_text, 'lab')
  const labParsed = await parseLabItems(report.extracted_text)
  await MedicalReport.findByIdAndUpdate(id, {
    summary_text: summary.text,
    summary_source: summary.source,
    lab_items: labParsed.lab_items || [],
    unavailable_tests: labParsed.unavailable_tests || [],
    status: 'processed',
  })
  return findReport(id, actor)
}

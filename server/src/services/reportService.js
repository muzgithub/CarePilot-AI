import crypto from 'crypto'
import fs from 'fs/promises'
import path from 'path'
import { fileURLToPath } from 'url'
import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { MedicalReport } from '../models/MedicalReport.js'
import { Patient } from '../models/Patient.js'
import { canAccessPatient, doctorAccessiblePatientIds } from './patientService.js'
import { generateJson, isGeminiConfigured } from '../utils/gemini.js'
import { applyPatientIdScope } from '../utils/scopeFilters.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const STORAGE_DIR = path.resolve(__dirname, '../../storage/reports')
const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED_EXT = ['txt', 'md', 'csv', 'pdf', 'log']

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function limitText(text, max = 12000) {
  const s = String(text || '')
  return s.length <= max ? s : `${s.slice(0, max)}…`
}

function mapRow(row, patient = null, full = false) {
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
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
  if (full) {
    data.extracted_text = row.extracted_text
    data.stored_path = row.stored_path
  }
  return data
}

async function canAccessReport(actor, report) {
  if (['admin', 'navigator'].includes(actor.role)) return true
  if (actor.role === 'patient') {
    return report.patient_user_id && String(report.patient_user_id) === String(actor._id)
  }
  if (actor.role === 'doctor') {
    const patient = await Patient.findById(report.patient_id)
    return patient ? canAccessPatient(actor, patient) : false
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

  const total = await MedicalReport.countDocuments(filter)
  const rows = await MedicalReport.find(filter)
    .sort({ created_at: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)

  const items = []
  for (const row of rows) {
    const patient = await Patient.findById(row.patient_id)
    items.push(mapRow(row, patient))
  }

  return {
    items,
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
    disclaimer: DISCLAIMER,
  }
}

async function extractText(filePath, ext) {
  if (['txt', 'md', 'csv', 'log'].includes(ext)) {
    try {
      const text = await fs.readFile(filePath, 'utf8')
      return limitText(text.trim())
    } catch {
      return ''
    }
  }
  if (ext === 'pdf') {
    try {
      const raw = await fs.readFile(filePath)
      const str = raw.toString('latin1')
      let text = ''
      const re = /\((\\.|[^\\)])*\)/g
      let m
      while ((m = re.exec(str))) {
        let chunk = m[0].slice(1, -1)
        chunk = chunk.replace(/\\n/g, '\n').replace(/\\r/g, '').replace(/\\t/g, '\t')
        chunk = chunk.replace(/\\(.)/g, '$1')
        if (/[A-Za-z0-9]/.test(chunk)) text += `${chunk} `
      }
      return limitText(text.replace(/\s+/g, ' ').trim())
    } catch {
      return ''
    }
  }
  return ''
}

async function summarize(title, extracted) {
  if (!String(extracted || '').trim()) {
    return {
      source: 'none',
      text: `Could not extract readable text from this file. ${DISCLAIMER}`,
    }
  }

  if (isGeminiConfigured()) {
    const json = await generateJson(
      `Summarize this medical report for a licensed clinician. Never diagnose. Do not invent values. Max 180 words. End with: ${DISCLAIMER}
Return JSON {"summary":"..."}
Title: ${title}
Text: ${extracted.slice(0, 8000)}`,
    )
    if (json?.summary) {
      let summary = String(json.summary).trim()
      if (!summary.includes('not a medical diagnosis')) summary += ` ${DISCLAIMER}`
      return { source: 'gemini', text: summary }
    }
  }

  const snippet = limitText(extracted, 500)
  return {
    source: 'rules',
    text: `Care coordinator report briefing for "${title}" (not a diagnosis). Key extracted content: ${snippet} ${DISCLAIMER}`,
  }
}

export async function findReport(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await MedicalReport.findById(id)
  if (!row) return null
  const patient = await Patient.findById(row.patient_id)
  const report = mapRow(row, patient, true)
  if (!(await canAccessReport(actor, report))) throw httpError('Forbidden', 403)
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
    throw httpError('Validation failed', 422, { file: 'File must be between 1 byte and 5MB.' })
  }

  const original = file.originalname || 'report.txt'
  const ext = path.extname(original).replace('.', '').toLowerCase()
  if (!ALLOWED_EXT.includes(ext)) {
    throw httpError('Validation failed', 422, {
      file: `Allowed types: ${ALLOWED_EXT.join(', ')}`,
    })
  }

  let title = String(fields.title || '').trim()
  if (!title) title = path.basename(original, path.extname(original)) || 'Medical report'

  await fs.mkdir(STORAGE_DIR, { recursive: true })
  const safeName = `report_${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}_${crypto.randomBytes(4).toString('hex')}.${ext}`
  const dest = path.join(STORAGE_DIR, safeName)
  await fs.writeFile(dest, file.buffer)

  const extracted = await extractText(dest, ext)
  const summary = await summarize(title, extracted)
  const relativePath = `storage/reports/${safeName}`

  const row = await MedicalReport.create({
    patient_id: patientId,
    uploaded_by_user_id: actor._id,
    title,
    file_name: original,
    stored_path: relativePath,
    mime_type: file.mimetype || null,
    status: extracted ? 'processed' : 'failed',
    extracted_text: extracted || null,
    summary_text: summary.text,
    summary_source: summary.source,
  })

  return findReport(row._id.toString(), actor)
}

export async function resummarizeReport(id, actor) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const report = await findReport(id, actor)
  if (!report) throw httpError('Report not found', 404)
  if (!report.extracted_text) {
    throw httpError('No extracted text available to summarize', 400)
  }
  const summary = await summarize(report.title, report.extracted_text)
  await MedicalReport.findByIdAndUpdate(id, {
    summary_text: summary.text,
    summary_source: summary.source,
    status: 'processed',
  })
  return findReport(id, actor)
}

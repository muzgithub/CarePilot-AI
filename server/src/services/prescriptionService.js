import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Doctor } from '../models/Doctor.js'
import { Patient } from '../models/Patient.js'
import { PharmacyMedicine } from '../models/PharmacyMedicine.js'
import { Prescription } from '../models/Prescription.js'
import { canAccessPatient } from './patientService.js'
import { generateFromPrescription } from './followUpService.js'
import { generateJsonWithMeta, isLlmConfigured } from '../utils/gemini.js'
import { applyDoctorIdScope, applyPatientIdScope } from '../utils/scopeFilters.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function mapItem(item) {
  return {
    medicine_id: item.medicine_id ? item.medicine_id.toString() : null,
    medicine_name: item.medicine_name,
    dosage: item.dosage,
    frequency: item.frequency,
    duration: item.duration,
    instructions: item.instructions || null,
    quantity: Number(item.quantity || 1),
    sort_order: Number(item.sort_order || 0),
  }
}

function mapPrescription(row, patient = null, doctor = null) {
  return {
    id: row._id.toString(),
    prescription_number: row.prescription_number,
    patient_id: row.patient_id.toString(),
    doctor_id: row.doctor_id.toString(),
    appointment_id: row.appointment_id ? row.appointment_id.toString() : null,
    patient_name: patient?.full_name || null,
    patient_code: patient?.patient_code || null,
    patient_user_id: patient?.user_id ? patient.user_id.toString() : null,
    doctor_name: doctor?.full_name || null,
    doctor_code: doctor?.doctor_code || null,
    doctor_user_id: doctor?.user_id ? doctor.user_id.toString() : null,
    status: row.status,
    notes: row.notes,
    source: row.source || 'structured',
    scan_file_name: row.scan_file_name || null,
    extracted_text: row.extracted_text || null,
    extraction_source: row.extraction_source || 'none',
    items: (row.items || []).map(mapItem),
    unavailable_items: (row.unavailable_items || []).map((item) => ({
      medicine_name: item.medicine_name,
      dosage: item.dosage,
      frequency: item.frequency,
      duration: item.duration,
      instructions: item.instructions || null,
      quantity: Number(item.quantity || 1),
      reason: item.reason || 'Not in pharmacy inventory',
      suggested_match: item.suggested_match || null,
    })),
    explanation: row.explanation,
    explanation_source: row.explanation_source,
    explanation_generated_at: row.explanation_generated_at,
    issued_at: row.issued_at,
    disclaimer: DISCLAIMER,
    created_at: row.created_at,
    updated_at: row.updated_at,
  }
}

async function mapPrescriptionDoc(row) {
  const [patient, doctor] = await Promise.all([
    Patient.findById(row.patient_id),
    Doctor.findById(row.doctor_id),
  ])
  return mapPrescription(row, patient, doctor)
}

async function mapPrescriptions(rows) {
  const patientIds = [...new Set(rows.map((row) => row.patient_id?.toString()).filter(Boolean))]
  const doctorIds = [...new Set(rows.map((row) => row.doctor_id?.toString()).filter(Boolean))]
  const [patients, doctors] = await Promise.all([
    patientIds.length ? Patient.find({ _id: { $in: patientIds } }).lean() : [],
    doctorIds.length ? Doctor.find({ _id: { $in: doctorIds } }).lean() : [],
  ])
  const patientMap = new Map(patients.map((p) => [p._id.toString(), p]))
  const doctorMap = new Map(doctors.map((d) => [d._id.toString(), d]))
  return rows.map((row) =>
    mapPrescription(
      row,
      patientMap.get(row.patient_id?.toString()) || null,
      doctorMap.get(row.doctor_id?.toString()) || null,
    ),
  )
}

async function assertAccess(actor, row, patient, doctor) {
  if (['admin', 'navigator', 'medical'].includes(actor.role)) return true
  if (actor.role === 'doctor') return doctor && String(doctor.user_id) === String(actor._id)
  if (actor.role === 'patient') return patient?.user_id && String(patient.user_id) === String(actor._id)
  return false
}

async function normalizeItems(rawItems) {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    throw httpError('Validation failed', 422, { items: 'At least one medicine item is required.' })
  }
  const items = []
  for (let i = 0; i < rawItems.length; i += 1) {
    const row = rawItems[i] || {}
    const name = String(row.medicine_name || '').trim()
    const dosage = String(row.dosage || '').trim()
    const frequency = String(row.frequency || '').trim()
    const duration = String(row.duration || '').trim()
    let quantity = Number(row.quantity ?? 1)
    if (!name) throw httpError('Validation failed', 422, { [`items.${i}.medicine_name`]: 'Required.' })
    if (!dosage) throw httpError('Validation failed', 422, { [`items.${i}.dosage`]: 'Required.' })
    if (!frequency) throw httpError('Validation failed', 422, { [`items.${i}.frequency`]: 'Required.' })
    if (!duration) throw httpError('Validation failed', 422, { [`items.${i}.duration`]: 'Required.' })
    if (Number.isNaN(quantity) || quantity < 1 || quantity > 999) quantity = 1

    let medicineId = row.medicine_id || null
    if (medicineId && !mongoose.isValidObjectId(medicineId)) medicineId = null
    if (!medicineId) {
      const found = await PharmacyMedicine.findOne({
        is_active: true,
        name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      })
      if (found) medicineId = found._id
    }

    items.push({
      medicine_id: medicineId,
      medicine_name: name,
      dosage,
      frequency,
      duration,
      instructions: String(row.instructions || '').trim() || null,
      quantity,
      sort_order: i,
    })
  }
  return items
}

export async function listPrescriptions(actor, query = {}) {
  const page = Math.max(1, Number(query.page) || 1)
  const perPage = Math.min(50, Math.max(5, Number(query.per_page || query.perPage) || 10))
  const filter = {}

  if (actor.role === 'patient') {
    await applyPatientIdScope(actor, filter, query.patient_id)
  } else if (actor.role === 'doctor') {
    const { empty } = await applyDoctorIdScope(actor, filter, query.doctor_id)
    if (empty) {
      return {
        items: [],
        pagination: { page, per_page: perPage, total: 0, total_pages: 1 },
        disclaimer: DISCLAIMER,
      }
    }
    await applyPatientIdScope(actor, filter, query.patient_id)
  } else {
    await applyPatientIdScope(actor, filter, query.patient_id)
    await applyDoctorIdScope(actor, filter, query.doctor_id)
  }

  if (query.status) filter.status = query.status

  const [total, rows] = await Promise.all([
    Prescription.countDocuments(filter),
    Prescription.find(filter)
      .sort({ created_at: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
  ])

  return {
    items: await mapPrescriptions(rows),
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
    disclaimer: DISCLAIMER,
  }
}

export async function findPrescription(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await Prescription.findById(id)
  if (!row) return null
  const patient = await Patient.findById(row.patient_id)
  const doctor = await Doctor.findById(row.doctor_id)
  if (!(await assertAccess(actor, row, patient, doctor))) throw httpError('Forbidden', 403)
  return mapPrescriptionDoc(row)
}

export async function createPrescription(input, actor) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)

  const patientId = String(input.patient_id || '').trim()
  if (!mongoose.isValidObjectId(patientId)) {
    throw httpError('Validation failed', 422, { patient_id: 'Patient is required.' })
  }
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)

  let doctor
  if (actor.role === 'doctor') {
    doctor = await Doctor.findOne({ user_id: actor._id })
  } else if (input.doctor_id && mongoose.isValidObjectId(input.doctor_id)) {
    doctor = await Doctor.findById(input.doctor_id)
  }
  if (!doctor) throw httpError('Validation failed', 422, { doctor_id: 'Doctor is required.' })

  const items = await normalizeItems(input.items)
  const row = await Prescription.create({
    prescription_number: await Prescription.nextNumber(),
    patient_id: patientId,
    doctor_id: doctor._id,
    appointment_id:
      input.appointment_id && mongoose.isValidObjectId(input.appointment_id)
        ? input.appointment_id
        : null,
    status: 'draft',
    notes: String(input.notes || '').trim() || null,
    items,
  })
  return mapPrescriptionDoc(row)
}

export async function uploadScannedPrescription(actor, fields, file) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)

  const patientId = String(fields.patient_id || '').trim()
  if (!mongoose.isValidObjectId(patientId)) {
    throw httpError('Validation failed', 422, { patient_id: 'Patient is required.' })
  }
  const patient = await Patient.findById(patientId)
  if (!patient) throw httpError('Patient not found', 404)
  if (!(await canAccessPatient(actor, patient))) throw httpError('Forbidden', 403)

  let doctor
  if (actor.role === 'doctor') {
    doctor = await Doctor.findOne({ user_id: actor._id })
  } else if (fields.doctor_id && mongoose.isValidObjectId(fields.doctor_id)) {
    doctor = await Doctor.findById(fields.doctor_id)
  } else {
    const { Assignment } = await import('../models/Assignment.js')
    const asg = await Assignment.findOne({ patient_id: patientId, status: 'active' }).sort({
      created_at: -1,
    })
    if (asg) doctor = await Doctor.findById(asg.doctor_id)
  }
  if (!doctor) throw httpError('Validation failed', 422, { doctor_id: 'Doctor is required.' })

  if (!file) throw httpError('Validation failed', 422, { file: 'A prescription image/PDF is required.' })
  if (!file.size || file.size > 8 * 1024 * 1024) {
    throw httpError('Validation failed', 422, { file: 'File must be between 1 byte and 8MB.' })
  }

  const crypto = await import('crypto')
  const fs = await import('fs/promises')
  const path = await import('path')
  const { fileURLToPath } = await import('url')
  const {
    extractDocumentContent,
    notifyCareDocumentStakeholders,
    parsePrescriptionItems,
    summarizeExtracted,
  } = await import('./documentExtractService.js')

  const __dirname = path.dirname(fileURLToPath(import.meta.url))
  const STORAGE_DIR = path.resolve(__dirname, '../../storage/prescriptions')
  const ALLOWED = [
    'pdf',
    'jpg',
    'jpeg',
    'png',
    'webp',
    'gif',
    'bmp',
    'tif',
    'tiff',
    'txt',
    'md',
    'doc',
    'docx',
    'rtf',
    'odt',
  ]
  const original = file.originalname || 'prescription.pdf'
  const ext = path.extname(original).replace('.', '').toLowerCase()
  if (!ALLOWED.includes(ext)) {
    throw httpError('Validation failed', 422, { file: `Allowed: ${ALLOWED.join(', ')}` })
  }

  await fs.mkdir(STORAGE_DIR, { recursive: true })
  const safeName = `rxscan_${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}_${crypto.randomBytes(4).toString('hex')}.${ext}`
  const dest = path.join(STORAGE_DIR, safeName)
  await fs.writeFile(dest, file.buffer)

  const extracted = await extractDocumentContent(dest, ext, file.mimetype, 'prescription')
  const parsed = await parsePrescriptionItems(extracted.text)
  let items = parsed.items
  let unavailableItems = parsed.unavailable_items
  if (!items.length && !unavailableItems.length) {
    items = [
      {
        medicine_id: null,
        medicine_name: 'Enter medicine from scan (OCR unreadable)',
        dosage: 'As written',
        frequency: 'As written',
        duration: 'As written',
        instructions:
          'Could not read the uploaded image automatically. Type each medicine line below or re-upload a clearer photo.',
        quantity: 1,
        sort_order: 0,
      },
    ]
  }
  const summary = await summarizeExtracted(
    `Scanned Rx — ${patient.full_name}`,
    extracted.text,
    'prescription',
  )

  const row = await Prescription.create({
    prescription_number: await Prescription.nextNumber(),
    patient_id: patientId,
    doctor_id: doctor._id,
    status: 'draft',
    source: 'scan',
    scan_file_name: original,
    scan_stored_path: `storage/prescriptions/${safeName}`,
    scan_mime_type: file.mimetype || null,
    extracted_text: extracted.text || null,
    extraction_source: extracted.source || 'none',
    notes: summary.text,
    items,
    unavailable_items: unavailableItems,
  })

  try {
    await notifyCareDocumentStakeholders({
      patient,
      title: row.prescription_number,
      kind: 'prescription',
      ctaUrl: '/app/prescriptions',
    })
  } catch {
    /* best-effort */
  }

  return mapPrescriptionDoc(row)
}

export async function updatePrescription(id, input, actor) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const row = await Prescription.findById(id)
  if (!row) throw httpError('Prescription not found', 404)
  if (row.status === 'cancelled') throw httpError('Cancelled prescriptions cannot be edited', 422)

  const doctor = await Doctor.findById(row.doctor_id)
  if (actor.role === 'doctor' && String(doctor?.user_id) !== String(actor._id)) {
    throw httpError('Forbidden', 403)
  }

  if (input.notes !== undefined) row.notes = String(input.notes || '').trim() || null
  if (input.items) row.items = await normalizeItems(input.items)
  await row.save()
  return mapPrescriptionDoc(row)
}

export async function issuePrescription(id, actor) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const row = await Prescription.findById(id)
  if (!row) throw httpError('Prescription not found', 404)
  const doctor = await Doctor.findById(row.doctor_id)
  if (actor.role === 'doctor' && String(doctor?.user_id) !== String(actor._id)) {
    throw httpError('Forbidden', 403)
  }
  if (row.status !== 'draft') throw httpError('Only draft prescriptions can be issued', 422)
  if (!row.items?.length) throw httpError('Cannot issue an empty prescription', 422)
  row.status = 'issued'
  row.issued_at = new Date()
  await row.save()
  try {
    await generateFromPrescription(id, actor)
  } catch {
    /* best-effort medicine reminders */
  }
  return mapPrescriptionDoc(row)
}

export async function cancelPrescription(id, actor) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) throw httpError('Forbidden', 403)
  const row = await Prescription.findById(id)
  if (!row) throw httpError('Prescription not found', 404)
  const doctor = await Doctor.findById(row.doctor_id)
  if (actor.role === 'doctor' && String(doctor?.user_id) !== String(actor._id)) {
    throw httpError('Forbidden', 403)
  }
  if (row.status !== 'cancelled') {
    row.status = 'cancelled'
    await row.save()
  }
  return mapPrescriptionDoc(row)
}

async function rulesExplain(row) {
  const items = (row.items || []).map((it) => ({
    medicine_name: it.medicine_name,
    purpose: `Supportive medication guidance for ${it.medicine_name} as prescribed.`,
    dosage_guidance: `Take ${it.dosage}, ${it.frequency}, for ${it.duration}.`,
    precautions: 'Follow clinician instructions. Report unexpected side effects promptly.',
  }))
  return {
    overview: `Plain-language overview of prescription ${row.prescription_number}. This is guidance only — not a diagnosis.`,
    items,
    disclaimer: DISCLAIMER,
  }
}

export async function explainPrescription(id, actor) {
  const mapped = await findPrescription(id, actor)
  if (!mapped) throw httpError('Prescription not found', 404)
  if (!mapped.items?.length) throw httpError('Prescription has no items to explain', 422)

  const row = await Prescription.findById(id)
  let explanation = null
  let source = 'rules'

  if (isLlmConfigured()) {
    const meta = await generateJsonWithMeta(
      `Explain this prescription in plain language for a patient. Never diagnose. Return JSON:
{"overview":"...","items":[{"medicine_name":"...","purpose":"...","dosage_guidance":"...","precautions":"..."}],"disclaimer":"..."}
Prescription: ${JSON.stringify(mapped.items)}`,
    )
    const json = meta.data
    if (json?.overview && Array.isArray(json.items)) {
      explanation = {
        overview: String(json.overview),
        items: json.items,
        disclaimer: json.disclaimer || DISCLAIMER,
      }
      source = meta.provider || 'gemini'
    }
  }
  if (!explanation) explanation = await rulesExplain(row)

  row.explanation = explanation
  row.explanation_source = source
  row.explanation_generated_at = new Date()
  await row.save()
  return mapPrescriptionDoc(row)
}

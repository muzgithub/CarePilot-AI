/**
 * Shared document extraction for lab reports & scanned prescriptions.
 * Text / PDF: local parse. Images: Gemini vision when configured, else rules note.
 */
import fs from 'fs/promises'
import path from 'path'
import { DISCLAIMER } from '../config/constants.js'
import { generateJson, generateJsonWithMeta, generateText, isGeminiConfigured, isLlmConfigured } from '../utils/gemini.js'
import { callGroqVision, isGroqConfigured } from '../utils/groq.js'
import { matchMedicinesToInventory } from './medicineMatchService.js'
import { extractPdfTextLocal, isFailedOcrText, ocrImageLocal } from '../utils/localOcr.js'

const IMAGE_EXT = ['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp', 'tif', 'tiff']
const TEXT_EXT = ['txt', 'md', 'csv', 'log', 'rtf']
const DOC_EXT = ['doc', 'docx', 'odt']

export function isImageExt(ext) {
  return IMAGE_EXT.includes(String(ext || '').toLowerCase())
}

export function limitText(text, max = 12000) {
  const s = String(text || '')
  return s.length <= max ? s : `${s.slice(0, max)}…`
}

async function extractPdfText(filePath) {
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

async function callGeminiVision(filePath, mimeType, prompt) {
  if (!isGeminiConfigured()) return null
  const { env } = await import('../config/env.js')
  const buf = await fs.readFile(filePath)
  const b64 = buf.toString('base64')
  const models = [...new Set([env.geminiModel || 'gemini-3.6-flash', 'gemini-3.6-flash', 'gemini-flash-latest'])]
  let lastStatus = 0

  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType || 'image/jpeg', data: b64 } },
              ],
            },
          ],
          generationConfig: { temperature: 0.2, maxOutputTokens: 2048 },
        }),
      })
      if (!res.ok) {
        lastStatus = res.status
        console.warn(`[gemini-vision] ${model} http_${res.status}`)
        continue
      }
      const decoded = await res.json()
      const text = decoded?.candidates?.[0]?.content?.parts?.[0]?.text
      if (text && String(text).trim()) return String(text).trim()
    } catch (err) {
      console.warn('[gemini-vision] error', err?.message || err)
    }
  }
  if (lastStatus === 429) {
    console.warn('[gemini-vision] quota exceeded — trying Groq vision, then local OCR')
  }
  return null
}

/** Gemini vision → Groq vision → local Tesseract OCR */
async function extractVisionWithFallback(filePath, mimeType, prompt) {
  if (isGeminiConfigured()) {
    const gemini = await callGeminiVision(filePath, mimeType, prompt)
    if (gemini) return { text: limitText(gemini), source: 'gemini' }
  }

  if (isGroqConfigured()) {
    const groq = await callGroqVision(filePath, mimeType, prompt)
    if (groq?.text) {
      console.info(`[ocr] Groq vision ok (${groq.model})`)
      return { text: limitText(groq.text), source: 'groq' }
    }
    console.warn('[ocr] Groq vision failed — trying local Tesseract')
  }

  const local = await ocrImageLocal(filePath)
  if (local) {
    console.info('[ocr] local Tesseract ok')
    return { text: limitText(local), source: 'local' }
  }

  return { text: '', source: 'none' }
}

function visionPromptForKind(kind) {
  if (kind === 'prescription') {
    return `This is a prescription scan (photo/PDF). Extract ALL medicine lines as plain text (name, dose, frequency, duration, qty). Note doctor/patient labels if visible. Never diagnose. Do not invent medicines. Return exact readable content.`
  }
  if (kind === 'intake') {
    return `This is a patient medical document for intake (prescription, lab report, or discharge summary). Extract all readable text: symptoms, allergies, medical history, current medicines, lab test names and values. Never diagnose. Do not invent data. Plain text only.`
  }
  return `This is a lab/medical report scan. Extract all readable test names, values, units, reference ranges, and notes as plain text. Never diagnose. Do not invent numbers.`
}

/**
 * @returns {{ text: string, source: 'local'|'gemini'|'groq'|'rules'|'none' }}
 */
export async function extractDocumentContent(filePath, ext, mimeType, kind = 'lab') {
  const e = String(ext || '').toLowerCase()
  const visionPrompt = visionPromptForKind(kind)

  if (TEXT_EXT.includes(e)) {
    try {
      const text = limitText((await fs.readFile(filePath, 'utf8')).trim())
      return { text, source: text ? 'local' : 'none' }
    } catch {
      return { text: '', source: 'none' }
    }
  }

  if (e === 'pdf') {
    const pdfText = await extractPdfTextLocal(filePath)
    if (pdfText) return { text: limitText(pdfText), source: 'local' }
    const text = await extractPdfText(filePath)
    if (text) return { text, source: 'local' }
    const vision = await extractVisionWithFallback(filePath, 'application/pdf', visionPrompt)
    if (vision.text) return vision
    return { text: '', source: 'none' }
  }

  if (isImageExt(e)) {
    const vision = await extractVisionWithFallback(
      filePath,
      mimeType || `image/${e === 'jpg' ? 'jpeg' : e}`,
      visionPrompt,
    )
    if (vision.text) return vision
    return { text: '', source: 'none' }
  }

  if (DOC_EXT.includes(e)) {
    // Best-effort: docx is a zip; try reading as utf8 + Gemini if configured
    if (e === 'docx') {
      try {
        const raw = await fs.readFile(filePath)
        const asLatin = raw.toString('latin1')
        const xmlChunks = asLatin.match(/<w:t[^>]*>([^<]*)<\/w:t>/g) || []
        const text = xmlChunks
          .map((t) => t.replace(/<[^>]+>/g, ''))
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim()
        if (text.length > 20) return { text: limitText(text), source: 'local' }
      } catch {
        /* fall through */
      }
    }
    const vision = await extractVisionWithFallback(
      filePath,
      mimeType || 'application/octet-stream',
      visionPrompt,
    )
    if (vision.text) return vision
    return { text: '', source: 'none' }
  }

  return { text: '', source: 'none' }
}

export async function summarizeExtracted(title, extracted, kind = 'lab') {
  if (isFailedOcrText(extracted)) {
    return {
      source: 'none',
      text:
        kind === 'prescription'
          ? `OCR could not read this scan clearly. Add medicines manually in the form below, or re-upload a sharper photo. ${DISCLAIMER}`
          : `OCR could not read this report clearly. Clinic staff should review the original file. ${DISCLAIMER}`,
    }
  }

  if (!String(extracted || '').trim()) {
    return {
      source: 'none',
      text: `Could not extract readable text from this file. ${DISCLAIMER}`,
    }
  }

  if (isLlmConfigured()) {
    const meta = await generateJsonWithMeta(
      kind === 'prescription'
        ? `Summarize this scanned prescription for a clinician. List medicines clearly. Never diagnose. Max 160 words. End with: ${DISCLAIMER}
Return JSON {"summary":"..."}
Title: ${title}
Text: ${extracted.slice(0, 8000)}`
        : `Summarize this medical/lab report for a licensed clinician. Never diagnose. Do not invent values. Max 180 words. End with: ${DISCLAIMER}
Return JSON {"summary":"..."}
Title: ${title}
Text: ${extracted.slice(0, 8000)}`,
    )
    const json = meta.data
    if (json?.summary) {
      let summary = String(json.summary).trim()
      if (!summary.includes('not a medical diagnosis')) summary += ` ${DISCLAIMER}`
      return { source: meta.provider || 'gemini', text: summary }
    }
  }

  const snippet = limitText(extracted, 500)
  return {
    source: 'rules',
    text: `Care coordinator briefing for "${title}" (not a diagnosis). Extracted: ${snippet} ${DISCLAIMER}`,
  }
}

/** Parse medicine lines from free text; split available vs unavailable inventory. */
export async function parsePrescriptionItems(extracted) {
  const rawItems = await parsePrescriptionItemsRaw(extracted)
  const matched = await matchMedicinesToInventory(rawItems)
  return {
    items: matched.items.map(({ medicine_id, medicine_name, dosage, frequency, duration, instructions, quantity, sort_order, in_stock, stock_qty }) => ({
      medicine_id,
      medicine_name,
      dosage,
      frequency,
      duration,
      instructions,
      quantity,
      sort_order,
      in_stock,
      stock_qty,
    })),
    unavailable_items: matched.unavailable_items,
  }
}

async function parsePrescriptionItemsRaw(extracted) {
  if (isFailedOcrText(extracted)) {
    return []
  }

  const fallback = [
    {
      medicine_name: 'See scanned prescription notes',
      dosage: 'As written',
      frequency: 'As written',
      duration: 'As written',
      instructions: limitText(extracted, 800),
      quantity: 1,
    },
  ]

  if (isLlmConfigured()) {
    const meta = await generateJsonWithMeta(
      `Extract medicines from this prescription text into JSON:
{"items":[{"medicine_name":"...","dosage":"...","frequency":"...","duration":"...","instructions":"...","quantity":1}]}
Use only what is present. If unclear, put details in instructions. Never invent brand names.
Text: ${String(extracted || '').slice(0, 6000)}`,
    )
    const json = meta.data
    if (Array.isArray(json?.items) && json.items.length) {
      return json.items
        .map((it, i) => ({
          medicine_name: String(it.medicine_name || it.name || `Item ${i + 1}`).slice(0, 120),
          dosage: String(it.dosage || 'As written').slice(0, 80),
          frequency: String(it.frequency || 'As written').slice(0, 80),
          duration: String(it.duration || 'As written').slice(0, 80),
          instructions: String(it.instructions || '').slice(0, 400) || null,
          quantity: Math.max(1, Math.min(999, Number(it.quantity) || 1)),
          sort_order: i,
        }))
        .filter((it) => it.medicine_name)
    }
  }

  const lines = String(extracted || '')
    .split(/\n|·|;/)
    .map((l) => l.trim())
    .filter((l) => l.length > 3 && /[A-Za-z]/.test(l))
  const items = []
  for (const line of lines.slice(0, 12)) {
    if (/disclaimer|diagnosis|patient|doctor|date|rx/i.test(line) && line.length < 40) continue
    items.push({
      medicine_name: line.slice(0, 80),
      dosage: 'As written',
      frequency: 'As written',
      duration: 'As written',
      instructions: line.slice(0, 200),
      quantity: 1,
      sort_order: items.length,
    })
  }
  return items.length ? items : fallback
}

export { isFailedOcrText }

/** Parse structured lab tests from OCR text. */
export async function parseLabItems(extracted) {
  const empty = { lab_items: [], unavailable_tests: [], source: 'none' }
  if (!String(extracted || '').trim()) return empty

  if (isLlmConfigured()) {
    const meta = await generateJsonWithMeta(
      `Parse this lab report OCR text. Never diagnose. Return ONLY JSON:
{
  "lab_items":[{"test_name":"...","value":"...","unit":"...","reference_range":"...","flag":"normal|high|low|unknown"}],
  "unavailable_tests":[{"test_name":"...","reason":"unreadable|missing_value|not_performed"}]
}
Put every readable test in lab_items. Put lines you cannot read confidently in unavailable_tests.
Text: ${String(extracted || '').slice(0, 8000)}`,
    )
    const json = meta.data
    if (json && typeof json === 'object') {
      return {
        lab_items: Array.isArray(json.lab_items)
          ? json.lab_items.map((t) => ({
              test_name: String(t.test_name || t.name || '').slice(0, 120),
              value: t.value != null ? String(t.value).slice(0, 40) : '',
              unit: t.unit ? String(t.unit).slice(0, 20) : '',
              reference_range: t.reference_range ? String(t.reference_range).slice(0, 40) : '',
              flag: ['normal', 'high', 'low', 'unknown'].includes(String(t.flag || '').toLowerCase())
                ? String(t.flag).toLowerCase()
                : 'unknown',
            }))
          : [],
        unavailable_tests: Array.isArray(json.unavailable_tests)
          ? json.unavailable_tests.map((t) => ({
              test_name: String(t.test_name || t.name || 'Unknown test').slice(0, 120),
              reason: String(t.reason || 'unreadable').slice(0, 80),
            }))
          : [],
        source: meta.provider || 'gemini',
      }
    }
  }

  const lines = String(extracted || '')
    .split(/\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 4)
  const lab_items = []
  const unavailable_tests = []
  for (const line of lines.slice(0, 30)) {
    const m = line.match(/^([A-Za-z][A-Za-z0-9\s\-/]+?)\s+([\d.]+)\s*([A-Za-z/%]*)/)
    if (m) {
      lab_items.push({
        test_name: m[1].trim().slice(0, 120),
        value: m[2],
        unit: m[3] || '',
        reference_range: '',
        flag: 'unknown',
      })
    } else if (/test|lab|result|value/i.test(line)) {
      unavailable_tests.push({ test_name: line.slice(0, 80), reason: 'unreadable' })
    }
  }
  return { lab_items, unavailable_tests, source: lab_items.length ? 'rules' : 'none' }
}

/** Prefill health interview fields from OCR text. */
export async function parseIntakeFromDocument(extracted, docType = 'general') {
  const base = {
    symptoms: '',
    symptom_duration: '',
    allergies: '',
    medical_history: '',
    current_medicines: '',
    notes: '',
    medicines: [],
    unavailable_medicines: [],
    lab_items: [],
    unavailable_tests: [],
    source: 'none',
  }
  if (!String(extracted || '').trim()) return base

  if (isLlmConfigured()) {
    const meta = await generateJsonWithMeta(
      `Extract patient intake fields from this ${docType} document OCR. Never diagnose. Return ONLY JSON:
{
  "symptoms":"",
  "symptom_duration":"",
  "allergies":"",
  "medical_history":"",
  "current_medicines":"",
  "notes":"",
  "medicines":[{"medicine_name":"...","dosage":"...","frequency":"...","duration":"..."}],
  "lab_items":[{"test_name":"...","value":"...","unit":"...","flag":"unknown"}]
}
Use empty strings when not found. Do not invent.
Text: ${String(extracted || '').slice(0, 8000)}`,
    )
    const json = meta.data
    if (json && typeof json === 'object') {
      const medicines = Array.isArray(json.medicines) ? json.medicines : []
      const matched = medicines.length ? await matchMedicinesToInventory(medicines) : { items: [], unavailable_items: [] }
      const labParsed = Array.isArray(json.lab_items) && json.lab_items.length
        ? { lab_items: json.lab_items, unavailable_tests: [], source: meta.provider || 'gemini' }
        : await parseLabItems(extracted)

      return {
        symptoms: String(json.symptoms || '').slice(0, 2000),
        symptom_duration: String(json.symptom_duration || '').slice(0, 200),
        allergies: String(json.allergies || '').slice(0, 1000),
        medical_history: String(json.medical_history || '').slice(0, 2000),
        current_medicines: String(json.current_medicines || '').slice(0, 2000),
        notes: String(json.notes || '').slice(0, 1000),
        medicines: matched.items,
        unavailable_medicines: matched.unavailable_items,
        lab_items: labParsed.lab_items || [],
        unavailable_tests: labParsed.unavailable_tests || [],
        source: meta.provider || 'gemini',
      }
    }
  }

  if (docType === 'prescription' || docType === 'general') {
    const rx = await parsePrescriptionItems(extracted)
    const medLines = [...rx.items, ...rx.unavailable_items].map((m) => m.medicine_name).join('; ')
    base.current_medicines = medLines || base.current_medicines
    base.medicines = rx.items
    base.unavailable_medicines = rx.unavailable_items
  }
  if (docType === 'lab' || docType === 'general') {
    const lab = await parseLabItems(extracted)
    base.lab_items = lab.lab_items
    base.unavailable_tests = lab.unavailable_tests
    base.source = lab.source
  }
  base.notes = limitText(extracted, 500)
  return base
}

/** Legacy export - raw parse only */
export async function parsePrescriptionItemsLegacy(extracted) {
  return parsePrescriptionItemsRaw(extracted)
}

export async function notifyCareDocumentStakeholders({
  patient,
  title,
  kind,
  ctaUrl = '/app/reports',
}) {
  const { deliverToUser, notifyAdmins } = await import('./notificationService.js')
  const { Assignment } = await import('../models/Assignment.js')
  const { Appointment } = await import('../models/Appointment.js')
  const { Doctor } = await import('../models/Doctor.js')

  const label = kind === 'prescription' ? 'scanned prescription' : 'lab/report'
  const body = `${patient.full_name} — new ${label}: “${title}”. Extracted content is ready to review.`

  await notifyAdmins(`New ${label} uploaded`, body, 'urgent')

  if (patient.user_id) {
    await deliverToUser({
      user_id: patient.user_id,
      channel: 'in_app',
      title: kind === 'prescription' ? 'Prescription scan received' : 'Lab report received',
      body: `Your ${label} “${title}” was uploaded. Clinic staff were notified.`,
      priority: 'normal',
      also_email: true,
      cta_url: ctaUrl,
      cta_label: 'Open',
    })
  }

  const doctorIds = new Set()
  const assignments = await Assignment.find({ patient_id: patient._id, status: 'active' }).select(
    'doctor_id',
  )
  assignments.forEach((a) => doctorIds.add(String(a.doctor_id)))
  const visits = await Appointment.find({
    patient_id: patient._id,
    status: { $in: ['scheduled', 'completed'] },
  })
    .sort({ scheduled_at: -1 })
    .limit(20)
    .select('doctor_id')
  visits.forEach((v) => doctorIds.add(String(v.doctor_id)))

  for (const docId of doctorIds) {
    const doctor = await Doctor.findById(docId)
    if (!doctor?.user_id) continue
    await deliverToUser({
      user_id: doctor.user_id,
      channel: 'in_app',
      title: kind === 'prescription' ? 'Scanned Rx for your patient' : 'New lab report for patient',
      body,
      priority: 'normal',
      also_email: true,
      cta_url: ctaUrl,
      cta_label: kind === 'prescription' ? 'Open prescriptions' : 'Open reports',
    })
  }
}

/** For text-only Gemini helpers used elsewhere */
export { generateText }

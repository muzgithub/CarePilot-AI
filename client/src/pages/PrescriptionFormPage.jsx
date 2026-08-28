import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  createPrescription,
  explainPrescription,
  fetchDoctors,
  fetchPatients,
  fetchPharmacyMedicines,
  fetchPrescription,
  issuePrescription,
  updatePrescription,
  uploadScannedPrescription,
} from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import {
  buildExplanationSpeech,
  buildPrescriptionSpeech,
  isSpeechSupported,
  speakText,
  stopSpeaking,
} from '../lib/speech'

const emptyItem = () => ({
  medicine_id: '',
  medicine_name: '',
  quantity: '1',
  dosage: '',
  frequency: '',
  duration: '',
  instructions: '',
})

export default function PrescriptionFormPage() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const isNew = !id || id === 'new'
  const fromVisit = params.get('from') === 'visit'
  const navigate = useNavigate()
  const { user } = useAuth()
  const { t } = useLanguage()
  const isDoctor = user?.role === 'doctor'
  const canScan = ['admin', 'navigator', 'doctor'].includes(user?.role)

  const [patients, setPatients] = useState([])
  const [doctors, setDoctors] = useState([])
  const [medicines, setMedicines] = useState([])
  const [patientId, setPatientId] = useState(params.get('patient_id') || '')
  const [doctorId, setDoctorId] = useState('')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState([emptyItem()])
  const [meta, setMeta] = useState(null)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [explaining, setExplaining] = useState(false)
  const [speaking, setSpeaking] = useState(false)
  const [speechMessage, setSpeechMessage] = useState('')
  const [scanFile, setScanFile] = useState(null)
  const [scanBusy, setScanBusy] = useState(false)
  const speechOk = isSpeechSupported()

  useEffect(() => {
    return () => {
      stopSpeaking()
    }
  }, [])

  useEffect(() => {
    let active = true
    Promise.all([
      fetchPatients({ page: 1, perPage: 50 }),
      isDoctor ? Promise.resolve({ data: { items: [] } }) : fetchDoctors({ page: 1, perPage: 50 }),
      fetchPharmacyMedicines({ page: 1, perPage: 50, active: 1 }),
    ]).then(([pRes, dRes, mRes]) => {
      if (!active) return
      setPatients(pRes?.data?.items || [])
      setDoctors(dRes?.data?.items || [])
      setMedicines(mRes?.data?.items || [])
    })
    return () => {
      active = false
    }
  }, [isDoctor])

  useEffect(() => {
    if (isNew) return
    let active = true
    fetchPrescription(id)
      .then((res) => {
        if (!active) return
        const rx = res?.data?.prescription
        if (!rx) throw new Error('Prescription not found')
        setMeta(rx)
        setPatientId(String(rx.patient_id))
        setDoctorId(String(rx.doctor_id))
        setNotes(rx.notes || '')
        setItems(
          (rx.items || []).map((item) => ({
            medicine_id: item.medicine_id ? String(item.medicine_id) : '',
            medicine_name: item.medicine_name,
            quantity: String(item.quantity || 1),
            dosage: item.dosage,
            frequency: item.frequency,
            duration: item.duration,
            instructions: item.instructions || '',
          })),
        )
      })
      .catch((err) => {
        if (active) setMessage(err?.response?.data?.message || err.message || 'Load failed')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, isNew])

  function updateItem(index, key, value) {
    setItems((prev) => prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)))
  }

  function pickMedicine(index, medicineId) {
    const med = medicines.find((m) => String(m.id) === String(medicineId))
    setItems((prev) =>
      prev.map((row, i) =>
        i === index
          ? {
              ...row,
              medicine_id: medicineId,
              medicine_name: med?.name || row.medicine_name,
            }
          : row,
      ),
    )
  }

  function addItem() {
    setItems((prev) => [...prev, emptyItem()])
  }

  function removeItem(index) {
    setItems((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    setMessage('')
    try {
      const payload = {
        patient_id: String(patientId),
        notes: notes || null,
        items: items.map((item) => ({
          medicine_id: item.medicine_id ? String(item.medicine_id) : null,
          medicine_name: item.medicine_name,
          quantity: Math.max(1, Number(item.quantity) || 1),
          dosage: item.dosage,
          frequency: item.frequency,
          duration: item.duration,
          instructions: item.instructions || null,
        })),
      }
      if (!isDoctor) {
        payload.doctor_id = String(doctorId)
      }

      if (isNew) {
        const res = await createPrescription(payload)
        navigate(`/app/prescriptions/${res.data.prescription.id}`, { replace: true })
        return
      }

      const res = await updatePrescription(id, payload)
      setMeta(res?.data?.prescription ?? null)
      setMessage('Prescription updated')
    } catch (err) {
      setErrors(err?.response?.data?.errors || {})
      setMessage(err?.response?.data?.message || err.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function handleIssue() {
    setSaving(true)
    setMessage('')
    try {
      const res = await issuePrescription(id)
      setMeta(res?.data?.prescription ?? null)
      setMessage('Prescription issued')
    } catch (err) {
      setMessage(err?.response?.data?.message || err.message || 'Issue failed')
    } finally {
      setSaving(false)
    }
  }

  async function handleExplain() {
    setExplaining(true)
    setMessage('')
    try {
      const res = await explainPrescription(id)
      setMeta(res?.data?.prescription ?? null)
      setMessage(
        `Explanation ready (${res?.data?.prescription?.explanation_source || 'unknown'})`,
      )
    } catch (err) {
      setMessage(err?.response?.data?.message || err.message || 'Explain failed')
    } finally {
      setExplaining(false)
    }
  }

  async function handleSpeak(kind) {
    setSpeechMessage('')
    if (!speechOk) {
      setSpeechMessage('Speech synthesis is not supported in this browser.')
      return
    }

    let text = ''
    if (kind === 'prescription') {
      text = buildPrescriptionSpeech(meta, items)
    } else if (kind === 'explanation') {
      text = buildExplanationSpeech(meta?.explanation, meta?.prescription_number)
    }

    if (!text.trim()) {
      setSpeechMessage(
        kind === 'explanation'
          ? 'Generate an AI explanation first, then play voice.'
          : 'Nothing to read aloud.',
      )
      return
    }

    try {
      setSpeaking(true)
      await speakText(text, {
        onEnd: () => setSpeaking(false),
      })
    } catch (err) {
      setSpeechMessage(err?.message || 'Could not start voice playback.')
    } finally {
      setSpeaking(false)
    }
  }

  function handleStopSpeech() {
    stopSpeaking()
    setSpeaking(false)
  }

  async function handleScanUpload(e) {
    e.preventDefault()
    if (!patientId || !scanFile) {
      setMessage('Select patient and a prescription scan/photo/PDF/document')
      return
    }
    setScanBusy(true)
    setMessage('')
    try {
      const res = await uploadScannedPrescription({
        patientId: String(patientId),
        doctorId: doctorId || undefined,
        file: scanFile,
      })
      const rx = res?.data?.prescription
      const unavailable = rx?.unavailable_items?.length || 0
      setMessage(
        `Extracted ${rx?.prescription_number} (${rx?.extraction_source}). ${rx?.items?.length || 0} in pharmacy${unavailable ? ` · ${unavailable} unavailable` : ''}. Opening draft...`,
      )
      if (rx?.id) navigate(`/app/prescriptions/${rx.id}`)
    } catch (err) {
      setMessage(err?.response?.data?.message || err.message || 'Scan upload failed')
    } finally {
      setScanBusy(false)
    }
  }

  if (loading) {
    return <main className="mx-auto max-w-3xl px-6 py-10 text-slate-400">{t('loading')}</main>
  }

  const readOnly =
    meta?.status === 'cancelled' ||
    meta?.status === 'issued' ||
    user?.role === 'patient'
  const explanation = meta?.explanation

  return (
    <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">
          {isNew ? 'New prescription' : meta?.prescription_number || 'Prescription'}
        </h1>
        <Link to="/app/prescriptions" className="mt-2 inline-block text-sm text-teal-400 hover:underline">
          ← Back
        </Link>
      </div>

      {fromVisit && isNew && (
        <div className="rounded-xl border border-teal-600/40 bg-teal-950/30 px-4 py-3 text-sm text-teal-100">
          <p className="font-semibold text-teal-300">Guided path · Complete visit → Issue Rx</p>
          <p className="mt-1 text-teal-100/80">
            Step 2 of 2: add medicines from stock, save, then press <strong>Issue</strong> so Pharmacy
            can give medicines.
          </p>
          <p className="mt-1 text-xs text-teal-200/60">Patient is pre-selected from the completed visit.</p>
        </div>
      )}

      {isNew && canScan && (
        <form
          onSubmit={handleScanUpload}
          className="space-y-3 rounded-2xl border border-teal-900/40 bg-teal-950/20 p-5"
        >
          <h2 className="text-sm font-semibold text-teal-200">{t('uploadScanRx')}</h2>
          <p className="text-xs text-slate-400">
            OCR chain: Gemini vision → Groq vision → local Tesseract. Supports images
            (JPG/PNG/WebP/GIF/BMP/TIFF), PDF, and documents (TXT/DOC/DOCX).
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm">
              Patient
              <select
                required
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              >
                <option value="">Select...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.patient_code} - {p.full_name}
                  </option>
                ))}
              </select>
            </label>
            {!isDoctor && (
              <label className="block text-sm">
                Doctor
                <select
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                >
                  <option value="">Use assignment</option>
                  {doctors.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.doctor_code} - {d.full_name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          <label className="block text-sm">
            Prescription file
            <input
              type="file"
              required
              accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.txt,.md,.doc,.docx,.rtf,.odt,image/*,application/pdf"
              onChange={(e) => setScanFile(e.target.files?.[0] || null)}
              className="mt-1 block w-full text-sm text-slate-400"
            />
          </label>
          <button
            type="submit"
            disabled={scanBusy}
            className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
          >
            {scanBusy ? t('loading') : t('uploadScanRx')}
          </button>
          <p className="text-xs text-slate-500">Or fill the structured form below.</p>
        </form>
      )}

      {message && <p className="text-sm text-teal-300">{message}</p>}

      {meta && (
        <p className="text-sm text-slate-400">
          Status: <span className="text-teal-300">{meta.status}</span> · {meta.patient_name} ·{' '}
          {meta.doctor_name}
          {meta.extraction_source && meta.extraction_source !== 'none' ? (
            <> · OCR: {meta.extraction_source}</>
          ) : null}
        </p>
      )}

      {meta?.source === 'scan' &&
        (!meta.extraction_source || meta.extraction_source === 'none') && (
          <div className="rounded-xl border border-amber-600/50 bg-amber-950/30 px-4 py-3 text-sm text-amber-100">
            <p className="font-semibold text-amber-300">OCR could not read this scan</p>
            <p className="mt-1 text-amber-100/90">
              Gemini and Groq vision could not read this scan. Local Tesseract also failed — add
              medicines manually below, or re-upload a sharper, well-lit photo (JPG/PNG).
            </p>
          </div>
        )}

      {meta?.source === 'scan' && meta.extraction_source === 'groq' && (
        <div className="rounded-xl border border-emerald-600/40 bg-emerald-950/30 px-4 py-3 text-sm text-emerald-100">
          <p className="font-semibold text-emerald-300">Groq vision OCR used</p>
          <p className="mt-1 text-emerald-100/80">
            Gemini was unavailable — Groq read the scan. Review medicine lines below before issuing.
          </p>
        </div>
      )}

      {meta?.source === 'scan' && meta.extraction_source === 'gemini' && (
        <div className="rounded-xl border border-violet-600/40 bg-violet-950/30 px-4 py-3 text-sm text-violet-100">
          <p className="font-semibold text-violet-300">Gemini vision OCR used</p>
          <p className="mt-1 text-violet-100/80">Review extracted medicines below before issuing.</p>
        </div>
      )}

      {meta?.source === 'scan' && meta.extraction_source === 'local' && (
        <div className="rounded-xl border border-teal-600/40 bg-teal-950/30 px-4 py-3 text-sm text-teal-100">
          <p className="font-semibold text-teal-300">Local OCR used (Tesseract)</p>
          <p className="mt-1 text-teal-100/80">
            Extracted via on-device OCR — review medicine lines below before issuing.
          </p>
        </div>
      )}

      {meta?.extracted_text && meta.source === 'scan' && (
        <details className="rounded-xl border border-slate-800 bg-slate-950/50 p-3 text-sm">
          <summary className="cursor-pointer text-slate-400">View raw OCR text</summary>
          <pre className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs text-slate-500">
            {meta.extracted_text}
          </pre>
        </details>
      )}

      {(meta?.unavailable_items || []).length > 0 && (
        <section className="rounded-2xl border border-amber-700/40 bg-amber-950/20 p-4 space-y-2">
          <h2 className="text-sm font-semibold text-amber-300">
            Unavailable medicines ({meta.unavailable_items.length})
          </h2>
          <p className="text-xs text-amber-100/80">
            These were read from the scan but are not in pharmacy inventory. Request stock or choose
            alternatives before issuing.
          </p>
          <ul className="space-y-2 text-sm">
            {meta.unavailable_items.map((item, i) => (
              <li key={i} className="rounded-lg border border-amber-800/40 bg-amber-950/30 px-3 py-2">
                <span className="font-medium text-amber-100">{item.medicine_name}</span>
                <span className="text-xs text-amber-200/70">
                  {' '}
                  · {item.dosage} · {item.frequency} · {item.reason}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!isNew && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-3">
          <div>
            <h2 className="text-lg font-medium text-slate-100">Voice prescription</h2>
            <p className="mt-1 text-sm text-slate-400">
              Browser speech synthesis reads medicines and the AI explanation aloud.
            </p>
          </div>
          {!speechOk && (
            <p className="text-sm text-amber-200/90">
              Speech synthesis is not available in this browser. Try Chrome or Edge.
            </p>
          )}
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={!speechOk || speaking}
              onClick={() => handleSpeak('prescription')}
              className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
            >
              {speaking ? 'Speaking...' : 'Play prescription'}
            </button>
            <button
              type="button"
              disabled={!speechOk || speaking || !explanation}
              onClick={() => handleSpeak('explanation')}
              className="rounded-lg border border-teal-500/40 px-4 py-2.5 text-sm text-teal-300 hover:bg-teal-500/10 disabled:opacity-60"
            >
              Play AI explanation
            </button>
            <button
              type="button"
              disabled={!speechOk || !speaking}
              onClick={handleStopSpeech}
              className="rounded-lg border border-slate-600 px-4 py-2.5 text-sm text-slate-300 hover:bg-slate-800 disabled:opacity-60"
            >
              Stop
            </button>
          </div>
          {speechMessage && <p className="text-sm text-teal-300">{speechMessage}</p>}
        </section>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-slate-300">Patient</span>
            <select
              required
              disabled={!isNew || readOnly}
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 disabled:opacity-60"
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patient_code} - {p.full_name}
                </option>
              ))}
            </select>
            {errors.patient_id && <span className="text-xs text-red-400">{errors.patient_id}</span>}
          </label>

          {!isDoctor && (
            <label className="block text-sm">
              <span className="text-slate-300">Doctor</span>
              <select
                required={isNew}
                disabled={!isNew || readOnly}
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 disabled:opacity-60"
              >
                <option value="">Select doctor...</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.doctor_code} - {d.full_name}
                  </option>
                ))}
              </select>
              {errors.doctor_id && <span className="text-xs text-red-400">{errors.doctor_id}</span>}
            </label>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-medium text-slate-300">Medicines</h2>
            {!readOnly && (
              <button
                type="button"
                onClick={addItem}
                className="text-xs text-teal-400 hover:underline"
              >
                + Add medicine
              </button>
            )}
          </div>
          {errors.items && <p className="text-xs text-red-400">{errors.items}</p>}

          {items.map((item, index) => (
            <div
              key={index}
              className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/40 p-4"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs text-slate-500">Item {index + 1}</p>
                {!readOnly && items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    className="text-xs text-red-400 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field
                  label="Medicine (from pharmacy)"
                  error={errors[`items.${index}.medicine_name`] || errors[`items.${index}.medicine_id`]}
                >
                  <select
                    required
                    disabled={readOnly}
                    value={item.medicine_id || ''}
                    onChange={(e) => pickMedicine(index, e.target.value)}
                    className="field"
                  >
                    <option value="">Select medicine</option>
                    {medicines.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                        {m.strength ? ` (${m.strength})` : ''}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Dosage" error={errors[`items.${index}.dosage`]}>
                  <input
                    required
                    disabled={readOnly}
                    value={item.dosage}
                    onChange={(e) => updateItem(index, 'dosage', e.target.value)}
                    className="field"
                    placeholder="e.g. 500 mg"
                  />
                </Field>
                <Field label="Quantity to dispense" error={errors[`items.${index}.quantity`]}>
                  <input
                    required
                    type="number"
                    min={1}
                    max={999}
                    disabled={readOnly}
                    value={item.quantity ?? '1'}
                    onChange={(e) => updateItem(index, 'quantity', e.target.value)}
                    className="field"
                  />
                </Field>
                <Field label="Frequency" error={errors[`items.${index}.frequency`]}>
                  <input
                    required
                    disabled={readOnly}
                    value={item.frequency}
                    onChange={(e) => updateItem(index, 'frequency', e.target.value)}
                    className="field"
                    placeholder="e.g. 1-0-1 after food"
                  />
                </Field>
                <Field label="Duration" error={errors[`items.${index}.duration`]}>
                  <input
                    required
                    disabled={readOnly}
                    value={item.duration}
                    onChange={(e) => updateItem(index, 'duration', e.target.value)}
                    className="field"
                    placeholder="e.g. 5 days"
                  />
                </Field>
              </div>
              <Field label="Instructions (optional)">
                <input
                  disabled={readOnly}
                  value={item.instructions}
                  onChange={(e) => updateItem(index, 'instructions', e.target.value)}
                  className="field"
                  placeholder="e.g. Take with water"
                />
              </Field>
            </div>
          ))}
        </div>

        <label className="block text-sm">
          <span className="text-slate-300">Notes</span>
          <textarea
            disabled={readOnly}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="field"
          />
        </label>

        {message && <p className="text-sm text-teal-300">{message}</p>}

        <div className="flex flex-wrap gap-3">
          {!readOnly && (
            <button
              type="submit"
              disabled={saving}
              className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
            >
              {saving ? 'Saving...' : isNew ? 'Create draft' : 'Save changes'}
            </button>
          )}
          {!isNew && meta?.status === 'draft' && (
            <button
              type="button"
              disabled={saving}
              onClick={handleIssue}
              className="rounded-lg border border-teal-500/40 px-4 py-2.5 text-sm text-teal-300 hover:bg-teal-500/10 disabled:opacity-60"
            >
              Issue prescription
            </button>
          )}
        </div>
      </form>

      {!isNew && (
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-medium text-slate-100">AI prescription explanation</h2>
              <p className="mt-1 text-sm text-slate-400">
                Purpose, dosage guidance, and precautions - not a diagnosis.
              </p>
            </div>
            <button
              type="button"
              disabled={explaining}
              onClick={handleExplain}
              className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
            >
              {explaining
                ? 'Generating...'
                : explanation
                  ? 'Regenerate explanation'
                  : 'Generate explanation'}
            </button>
          </div>

          {meta?.explanation_source && meta.explanation_source !== 'none' && (
            <p className="text-xs text-slate-500">
              Source: {meta.explanation_source}
              {meta.explanation_generated_at ? ` · ${meta.explanation_generated_at}` : ''}
            </p>
          )}

          {!explanation && (
            <p className="text-sm text-slate-500">
              No explanation yet. Generate one to see purpose, dosage, and precautions.
            </p>
          )}

          {explanation && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed text-slate-200">{explanation.overview}</p>
              {(explanation.items || []).map((item, index) => (
                <article
                  key={`${item.medicine_name}-${index}`}
                  className="rounded-xl border border-slate-800 bg-slate-950/50 p-4 space-y-2"
                >
                  <h3 className="font-medium text-teal-300">{item.medicine_name}</h3>
                  <p className="text-sm text-slate-300">
                    <span className="text-slate-500">Purpose: </span>
                    {item.purpose}
                  </p>
                  <p className="text-sm text-slate-300">
                    <span className="text-slate-500">Dosage: </span>
                    {item.dosage_guidance}
                  </p>
                  <p className="text-sm text-slate-300">
                    <span className="text-slate-500">Precautions: </span>
                    {item.precautions}
                  </p>
                </article>
              ))}
              <p className="text-xs text-amber-200/90 border border-amber-500/20 rounded-lg px-3 py-2 bg-amber-500/5">
                {explanation.disclaimer || meta?.disclaimer}
              </p>
            </div>
          )}
        </section>
      )}
    </main>
  )
}

function Field({ label, error, children }) {
  return (
    <label className="block text-sm">
      <span className="text-slate-300">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-red-400">{error}</span>}
    </label>
  )
}

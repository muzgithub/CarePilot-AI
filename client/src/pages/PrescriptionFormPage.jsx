import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import AppPageShell from '../components/AppPageShell'
import GlassLoader from '../components/GlassLoader'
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
    return (
      <AppPageShell title={isNew ? 'New prescription' : 'Prescription'}>
        <GlassLoader variant="list" label="Loading prescription…" />
      </AppPageShell>
    )
  }

  const readOnly =
    meta?.status === 'cancelled' ||
    meta?.status === 'issued' ||
    user?.role === 'patient'
  const explanation = meta?.explanation

  return (
    <AppPageShell
      title={isNew ? 'New prescription' : meta?.prescription_number || 'Prescription'}
      subtitle={
        meta
          ? `${meta.patient_name} · ${meta.doctor_name}${meta.extraction_source && meta.extraction_source !== 'none' ? ` · OCR: ${meta.extraction_source}` : ''}`
          : 'Create a digital prescription from pharmacy stock or upload a scanned prescription'
      }
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {meta?.status ? <span className="cp-badge">{meta.status}</span> : null}
          <Link to="/app/prescriptions" className="cp-btn">
            ← Back to medicines
          </Link>
        </div>
      }
    >
      {fromVisit && isNew && (
        <div
          className="cp-card p-4 text-sm"
          style={{
            borderColor: 'var(--cp-accent)',
            background: 'var(--cp-surface-2)',
          }}
        >
          <p className="font-semibold" style={{ color: 'var(--cp-accent)' }}>
            Guided path · Complete visit → Issue Rx
          </p>
          <p className="mt-1" style={{ color: 'var(--cp-text)' }}>
            Step 2 of 2: add medicines from stock, save, then press <strong>Issue prescription</strong> so
            Pharmacy can dispense medicines.
          </p>
          <p className="mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
            Patient is pre-selected from the completed visit.
          </p>
        </div>
      )}

      {isNew && canScan && (
        <form onSubmit={handleScanUpload} className="cp-card cp-erp-form-card space-y-4 p-5">
          <div>
            <h2 className="text-base font-semibold" style={{ color: 'var(--cp-text)' }}>
              {t('uploadScanRx')}
            </h2>
            <p className="mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
              Supports images (JPG/PNG/WebP/GIF/BMP/TIFF), PDF, and documents (TXT/DOC/DOCX). OCR
              extracts medicines into a draft automatically.
            </p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm">
              <span className="mb-1 block font-medium" style={{ color: 'var(--cp-text)' }}>
                Patient
              </span>
              <select
                required
                value={patientId}
                onChange={(e) => setPatientId(e.target.value)}
                className="field field-input w-full"
              >
                <option value="">Select patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.patient_code} - {p.full_name}
                  </option>
                ))}
              </select>
            </label>
            {!isDoctor && (
              <label className="block text-sm">
                <span className="mb-1 block font-medium" style={{ color: 'var(--cp-text)' }}>
                  Doctor
                </span>
                <select
                  value={doctorId}
                  onChange={(e) => setDoctorId(e.target.value)}
                  className="field field-input w-full"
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
            <span className="mb-1 block font-medium" style={{ color: 'var(--cp-text)' }}>
              Prescription file
            </span>
            <input
              type="file"
              required
              accept=".pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.txt,.md,.doc,.docx,.rtf,.odt,image/*,application/pdf"
              onChange={(e) => setScanFile(e.target.files?.[0] || null)}
              className="field field-input block w-full text-sm"
            />
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button type="submit" disabled={scanBusy} className="cp-btn cp-btn-primary">
              {scanBusy ? t('loading') : t('uploadScanRx')}
            </button>
            <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>
              Or fill the structured form below.
            </span>
          </div>
        </form>
      )}

      {message && (
        <div
          className="cp-alert text-sm"
          style={{
            borderColor: 'var(--cp-accent)',
            background: 'var(--cp-surface-2)',
            color: 'var(--cp-text)',
          }}
        >
          {message}
        </div>
      )}

      {meta?.source === 'scan' &&
        (!meta.extraction_source || meta.extraction_source === 'none') && (
          <div
            className="cp-alert text-sm"
            style={{
              borderColor: 'var(--cp-warn-border)',
              background: 'var(--cp-warn-bg)',
              color: 'var(--cp-warn-text)',
            }}
          >
            <p className="font-semibold">OCR could not read this scan</p>
            <p className="mt-1">
              Add medicines manually below, or re-upload a sharper, well-lit photo (JPG/PNG).
            </p>
          </div>
        )}

      {meta?.source === 'scan' &&
        meta.extraction_source &&
        meta.extraction_source !== 'none' && (
          <div
            className="cp-alert text-sm"
            style={{
              borderColor: 'var(--cp-accent)',
              background: 'var(--cp-surface-2)',
              color: 'var(--cp-text)',
            }}
          >
            <p className="font-semibold" style={{ color: 'var(--cp-accent)' }}>
              OCR used: {meta.extraction_source}
            </p>
            <p className="mt-1" style={{ color: 'var(--cp-muted)' }}>
              Review the extracted medicine lines below before issuing.
            </p>
          </div>
        )}

      {meta?.extracted_text && meta.source === 'scan' && (
        <details className="cp-card p-4 text-sm">
          <summary className="cursor-pointer font-medium" style={{ color: 'var(--cp-muted)' }}>
            View raw OCR text
          </summary>
          <pre
            className="mt-2 max-h-48 overflow-auto whitespace-pre-wrap text-xs"
            style={{ color: 'var(--cp-muted)' }}
          >
            {meta.extracted_text}
          </pre>
        </details>
      )}

      {(meta?.unavailable_items || []).length > 0 && (
        <section
          className="cp-card space-y-2 p-4"
          style={{
            borderColor: 'var(--cp-warn-border)',
            background: 'var(--cp-warn-bg)',
            color: 'var(--cp-warn-text)',
          }}
        >
          <h2 className="text-sm font-semibold">
            Unavailable medicines ({meta.unavailable_items.length})
          </h2>
          <p className="text-xs">
            These were read from the scan but are not in pharmacy inventory. Request stock or choose
            alternatives before issuing.
          </p>
          <ul className="space-y-2 text-sm">
            {meta.unavailable_items.map((item, i) => (
              <li
                key={i}
                className="rounded-lg border px-3 py-2"
                style={{ borderColor: 'var(--cp-warn-border)' }}
              >
                <span className="font-medium">{item.medicine_name}</span>
                <span className="text-xs opacity-80">
                  {' '}
                  · {item.dosage} · {item.frequency} · {item.reason}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!isNew && (
        <section className="cp-card cp-erp-form-card space-y-3 p-5">
          <div>
            <h2 className="text-base font-semibold" style={{ color: 'var(--cp-text)' }}>
              Voice prescription
            </h2>
            <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
              Browser speech synthesis reads medicines and the AI explanation aloud.
            </p>
          </div>
          {!speechOk && (
            <p className="text-sm" style={{ color: 'var(--cp-warn-text)' }}>
              Speech synthesis is not available in this browser. Try Chrome or Edge.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={!speechOk || speaking}
              onClick={() => handleSpeak('prescription')}
              className="cp-btn cp-btn-primary"
            >
              {speaking ? 'Speaking...' : 'Play prescription'}
            </button>
            <button
              type="button"
              disabled={!speechOk || speaking || !explanation}
              onClick={() => handleSpeak('explanation')}
              className="cp-btn"
            >
              Play AI explanation
            </button>
            <button
              type="button"
              disabled={!speechOk || !speaking}
              onClick={handleStopSpeech}
              className="cp-btn"
            >
              Stop
            </button>
          </div>
          {speechMessage && (
            <p className="text-sm" style={{ color: 'var(--cp-accent)' }}>
              {speechMessage}
            </p>
          )}
        </section>
      )}

      <form onSubmit={handleSubmit} className="cp-card cp-erp-form-card space-y-5 p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="mb-1 block font-medium" style={{ color: 'var(--cp-text)' }}>
              Patient
            </span>
            <select
              required
              disabled={!isNew || readOnly}
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="field field-input w-full disabled:opacity-60"
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patient_code} - {p.full_name}
                </option>
              ))}
            </select>
            {errors.patient_id && (
              <span className="mt-1 block text-xs" style={{ color: 'var(--cp-danger)' }}>
                {errors.patient_id}
              </span>
            )}
          </label>

          {!isDoctor && (
            <label className="block text-sm">
              <span className="mb-1 block font-medium" style={{ color: 'var(--cp-text)' }}>
                Doctor
              </span>
              <select
                required={isNew}
                disabled={!isNew || readOnly}
                value={doctorId}
                onChange={(e) => setDoctorId(e.target.value)}
                className="field field-input w-full disabled:opacity-60"
              >
                <option value="">Select doctor...</option>
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.doctor_code} - {d.full_name}
                  </option>
                ))}
              </select>
              {errors.doctor_id && (
                <span className="mt-1 block text-xs" style={{ color: 'var(--cp-danger)' }}>
                  {errors.doctor_id}
                </span>
              )}
            </label>
          )}
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold" style={{ color: 'var(--cp-text)' }}>
              Medicines
            </h2>
            {!readOnly && (
              <button type="button" onClick={addItem} className="cp-btn text-xs">
                + Add medicine
              </button>
            )}
          </div>
          {errors.items && (
            <p className="text-xs" style={{ color: 'var(--cp-danger)' }}>
              {errors.items}
            </p>
          )}

          {items.map((item, index) => (
            <div
              key={index}
              className="space-y-3 rounded-xl border p-4"
              style={{
                borderColor: 'var(--cp-border)',
                background: 'var(--cp-surface-2)',
              }}
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold" style={{ color: 'var(--cp-muted)' }}>
                  Medicine #{index + 1}
                </p>
                {!readOnly && items.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeItem(index)}
                    className="text-xs font-medium hover:underline"
                    style={{ color: 'var(--cp-danger)' }}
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
                    className="field field-input w-full"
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
                    className="field field-input w-full"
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
                    className="field field-input w-full"
                  />
                </Field>
                <Field label="Frequency" error={errors[`items.${index}.frequency`]}>
                  <input
                    required
                    disabled={readOnly}
                    value={item.frequency}
                    onChange={(e) => updateItem(index, 'frequency', e.target.value)}
                    className="field field-input w-full"
                    placeholder="e.g. 1-0-1 after food"
                  />
                </Field>
                <Field label="Duration" error={errors[`items.${index}.duration`]}>
                  <input
                    required
                    disabled={readOnly}
                    value={item.duration}
                    onChange={(e) => updateItem(index, 'duration', e.target.value)}
                    className="field field-input w-full"
                    placeholder="e.g. 5 days"
                  />
                </Field>
              </div>
              <Field label="Instructions (optional)">
                <input
                  disabled={readOnly}
                  value={item.instructions}
                  onChange={(e) => updateItem(index, 'instructions', e.target.value)}
                  className="field field-input w-full"
                  placeholder="e.g. Take with water"
                />
              </Field>
            </div>
          ))}
        </div>

        <label className="block text-sm">
          <span className="mb-1 block font-medium" style={{ color: 'var(--cp-text)' }}>
            Notes
          </span>
          <textarea
            disabled={readOnly}
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="field field-input w-full"
          />
        </label>

        <div className="flex flex-wrap gap-3">
          {!readOnly && (
            <button type="submit" disabled={saving} className="cp-btn cp-btn-primary">
              {saving ? 'Saving...' : isNew ? 'Create draft' : 'Save changes'}
            </button>
          )}
          {!isNew && meta?.status === 'draft' && (
            <button type="button" disabled={saving} onClick={handleIssue} className="cp-btn">
              Issue prescription
            </button>
          )}
        </div>
      </form>

      {!isNew && (
        <section className="cp-card cp-erp-form-card space-y-4 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold" style={{ color: 'var(--cp-text)' }}>
                AI prescription explanation
              </h2>
              <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
                Purpose, dosage guidance, and precautions — not a diagnosis.
              </p>
            </div>
            <button
              type="button"
              disabled={explaining}
              onClick={handleExplain}
              className="cp-btn cp-btn-primary"
            >
              {explaining
                ? 'Generating...'
                : explanation
                  ? 'Regenerate explanation'
                  : 'Generate explanation'}
            </button>
          </div>

          {meta?.explanation_source && meta.explanation_source !== 'none' && (
            <p className="text-xs" style={{ color: 'var(--cp-faint)' }}>
              Source: {meta.explanation_source}
              {meta.explanation_generated_at ? ` · ${meta.explanation_generated_at}` : ''}
            </p>
          )}

          {!explanation && (
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
              No explanation yet. Generate one to see purpose, dosage, and precautions.
            </p>
          )}

          {explanation && (
            <div className="space-y-4">
              <p className="text-sm leading-relaxed" style={{ color: 'var(--cp-text)' }}>
                {explanation.overview}
              </p>
              {(explanation.items || []).map((item, index) => (
                <article
                  key={`${item.medicine_name}-${index}`}
                  className="space-y-2 rounded-xl border p-4"
                  style={{
                    borderColor: 'var(--cp-border)',
                    background: 'var(--cp-surface-2)',
                  }}
                >
                  <h3 className="font-semibold" style={{ color: 'var(--cp-accent)' }}>
                    {item.medicine_name}
                  </h3>
                  <p className="text-sm" style={{ color: 'var(--cp-text)' }}>
                    <span style={{ color: 'var(--cp-muted)' }}>Purpose: </span>
                    {item.purpose}
                  </p>
                  <p className="text-sm" style={{ color: 'var(--cp-text)' }}>
                    <span style={{ color: 'var(--cp-muted)' }}>Dosage: </span>
                    {item.dosage_guidance}
                  </p>
                  <p className="text-sm" style={{ color: 'var(--cp-text)' }}>
                    <span style={{ color: 'var(--cp-muted)' }}>Precautions: </span>
                    {item.precautions}
                  </p>
                </article>
              ))}
              <p
                className="cp-alert text-xs"
                style={{
                  borderColor: 'var(--cp-warn-border)',
                  background: 'var(--cp-warn-bg)',
                  color: 'var(--cp-warn-text)',
                }}
              >
                {explanation.disclaimer || meta?.disclaimer}
              </p>
            </div>
          )}
        </section>
      )}
    </AppPageShell>
  )
}

function Field({ label, error, children }) {
  return (
    <label className="block text-sm">
      <span className="mb-1 block font-medium" style={{ color: 'var(--cp-text)' }}>
        {label}
      </span>
      {children}
      {error && (
        <span className="mt-1 block text-xs" style={{ color: 'var(--cp-danger)' }}>
          {error}
        </span>
      )}
    </label>
  )
}

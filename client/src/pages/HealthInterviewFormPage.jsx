import Icon from '../components/Icon'
import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createHealthInterview, fetchPatients, ocrPrefillInterview } from '../api/client'
import GlassLoader from '../components/GlassLoader'
import { useAuth } from '../context/AuthContext'
import { isSpeechRecognitionSupported, listenOnce } from '../lib/speech'

const DISCLAIMER =
  'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'

const STEPS = ['Patient', 'Symptoms', 'History', 'Documents', 'Lifestyle', 'Review']

const DOC_ACCEPT =
  '.pdf,.jpg,.jpeg,.png,.webp,.gif,.bmp,.tif,.tiff,.txt,.md,.doc,.docx,.rtf,.odt,image/*,application/pdf'

const initialForm = {
  patient_id: '',
  symptoms: '',
  symptom_duration: '',
  allergies: '',
  medical_history: '',
  current_medicines: '',
  diet: '',
  exercise: '',
  sleep_hours: '',
  water_intake_liters: '',
  smoking: 'no',
  alcohol: 'no',
  stress_level: 'moderate',
}

export default function HealthInterviewFormPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const [step, setStep] = useState(0)
  const [form, setForm] = useState(initialForm)
  const [patients, setPatients] = useState([])
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [saving, setSaving] = useState(false)
  const [loadingPatients, setLoadingPatients] = useState(true)
  const [listening, setListening] = useState(false)
  const [voiceError, setVoiceError] = useState('')
  const [uploadQueue, setUploadQueue] = useState([])
  const [ocrBusy, setOcrBusy] = useState(false)
  const [ocrPreview, setOcrPreview] = useState(null)
  const canVoice = isSpeechRecognitionSupported()

  useEffect(() => {
    let active = true
    fetchPatients({ search: '', page: 1, perPage: 50 })
      .then((res) => {
        if (!active) return
        const items = res?.data?.items || []
        setPatients(items)
        if (user?.role === 'patient' && items.length === 1) {
          setForm((prev) => ({ ...prev, patient_id: String(items[0].id) }))
        }
      })
      .catch((err) => {
        if (active) {
          setMessage(err?.response?.data?.message || err.message || 'Could not load patients')
        }
      })
      .finally(() => {
        if (active) setLoadingPatients(false)
      })
    return () => {
      active = false
    }
  }, [user?.role])

  const selectedPatient = useMemo(
    () => patients.find((p) => String(p.id) === String(form.patient_id)),
    [patients, form.patient_id],
  )

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleVoiceSymptoms() {
    setVoiceError('')
    if (!canVoice) {
      setVoiceError('Voice input needs Chrome/Edge with microphone permission.')
      return
    }
    setListening(true)
    try {
      const transcript = await listenOnce({
        lang: 'en-IN',
        interim: (text) => {
          if (text) updateField('symptoms', text)
        },
      })
      if (transcript) {
        updateField('symptoms', transcript)
      } else {
        setVoiceError('No speech captured. Try again.')
      }
    } catch (err) {
      setVoiceError(err?.message || 'Microphone failed')
    } finally {
      setListening(false)
    }
  }

  function validateStep() {
    const next = {}
    if (step === 0 && !form.patient_id) next.patient_id = 'Select a patient.'
    if (step === 1) {
      if (!form.symptoms.trim() || form.symptoms.trim().length < 3) {
        next.symptoms = 'Describe symptoms (min 3 characters).'
      }
      if (!form.symptom_duration.trim()) next.symptom_duration = 'Duration is required.'
    }
    setErrors(next)
    return Object.keys(next).length === 0
  }

  function nextStep() {
    if (!validateStep()) return
    setStep((s) => Math.min(STEPS.length - 1, s + 1))
  }

  function applyOcrPrefill(prefill) {
    if (!prefill) return
    setForm((prev) => ({
      ...prev,
      symptoms: prefill.symptoms?.trim() ? prefill.symptoms : prev.symptoms,
      symptom_duration: prefill.symptom_duration?.trim() ? prefill.symptom_duration : prev.symptom_duration,
      allergies: prefill.allergies?.trim() ? prefill.allergies : prev.allergies,
      medical_history: prefill.medical_history?.trim() ? prefill.medical_history : prev.medical_history,
      current_medicines: prefill.current_medicines?.trim() ? prefill.current_medicines : prev.current_medicines,
    }))
    setOcrPreview(prefill)
  }

  async function handleOcrUpload(e) {
    const file = e.target.files?.[0]
    if (!file) return
    const docType = e.target.dataset.docType || 'general'
    setOcrBusy(true)
    setMessage('')
    try {
      const res = await ocrPrefillInterview({ file, docType })
      applyOcrPrefill(res?.data?.prefill)
      setUploadQueue((prev) => [...prev, { file, doc_type: docType }])
      setMessage(
        `OCR complete (${res?.data?.extraction_source || 'rules'}). Form fields updated — review before submit.`,
      )
    } catch (err) {
      setMessage(err?.response?.data?.message || err.message || 'OCR failed')
    } finally {
      setOcrBusy(false)
      e.target.value = ''
    }
  }

  async function handleSubmit() {
    if (!validateStep()) return
    setSaving(true)
    setMessage('')
    setErrors({})
    try {
      const payload = {
        ...form,
        patient_id: String(form.patient_id),
        sleep_hours: form.sleep_hours === '' ? null : Number(form.sleep_hours),
        water_intake_liters:
          form.water_intake_liters === '' ? null : Number(form.water_intake_liters),
      }
      const res = await createHealthInterview(payload, {
        files: uploadQueue.map((u) => u.file),
        docTypes: uploadQueue.map((u) => u.doc_type),
      })
      const interviewId = res?.data?.interview?.id
      if (user?.role === 'patient' && interviewId) {
        navigate(`/app/health-interviews/${interviewId}/suggest-book`, { replace: true })
      } else if (interviewId) {
        navigate(`/app/health-interviews/${interviewId}`, { replace: true })
      }
    } catch (err) {
      const apiErrors = err?.response?.data?.errors
      if (apiErrors) setErrors(apiErrors)
      setMessage(err?.response?.data?.message || err.message || 'Submit failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Tell your symptoms</h1>
        <Link
          to="/app/health-interviews"
          className="mt-2 inline-block text-sm text-teal-400 hover:underline"
        >
          ← Back to interviews
        </Link>
      </div>

      <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
        {DISCLAIMER}
      </div>

      <div className="flex flex-wrap gap-2">
        {STEPS.map((label, index) => (
          <span
            key={label}
            className={`rounded-full px-3 py-1 text-xs ${
              index === step
                ? 'bg-teal-500 text-slate-950'
                : index < step
                  ? 'bg-teal-500/20 text-teal-300'
                  : 'bg-slate-800 text-slate-400'
            }`}
          >
            {index + 1}. {label}
          </span>
        ))}
      </div>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
        {step === 0 && (
          <>
            <h2 className="text-lg font-medium">Select patient</h2>
            {loadingPatients ? (
              <GlassLoader variant="inline" label="Loading patients…" />
            ) : (
              <label className="block text-sm">
                <span className="text-slate-300">Patient</span>
                <select
                  value={form.patient_id}
                  onChange={(e) => updateField('patient_id', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                >
                  <option value="">Choose patient...</option>
                  {patients.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.patient_code} - {p.full_name}
                    </option>
                  ))}
                </select>
                {errors.patient_id && (
                  <span className="mt-1 block text-xs text-red-400">{errors.patient_id}</span>
                )}
              </label>
            )}
          </>
        )}

        {step === 1 && (
          <>
            <h2 className="text-lg font-medium">Symptoms</h2>
            <Field label="Symptoms" error={errors.symptoms}>
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleVoiceSymptoms}
                  disabled={listening}
                  className="rounded-lg border border-teal-500/40 px-3 py-1.5 text-xs text-teal-200 hover:bg-teal-500/10 disabled:opacity-60"
                >
                  {listening ? 'Listening... speak now' : <><Icon name="mic" size={13} className="cp-inline-icon" />Speak symptoms</>}
                </button>
                {!canVoice && (
                  <span className="text-xs text-slate-500">Voice needs Chrome/Edge</span>
                )}
              </div>
              {voiceError && <p className="mb-2 text-xs text-amber-300">{voiceError}</p>}
              <textarea
                rows={4}
                value={form.symptoms}
                onChange={(e) => updateField('symptoms', e.target.value)}
                className="field"
                placeholder="Describe what the patient is experiencing - or use Speak symptoms"
              />
            </Field>
            <Field label="Duration" error={errors.symptom_duration}>
              <input
                value={form.symptom_duration}
                onChange={(e) => updateField('symptom_duration', e.target.value)}
                className="field"
                placeholder="e.g. 3 days, 2 weeks"
              />
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <h2 className="text-lg font-medium">History & medicines</h2>
            <Field label="Allergies" error={errors.allergies}>
              <textarea
                rows={2}
                value={form.allergies}
                onChange={(e) => updateField('allergies', e.target.value)}
                className="field"
              />
            </Field>
            <Field label="Medical history" error={errors.medical_history}>
              <textarea
                rows={3}
                value={form.medical_history}
                onChange={(e) => updateField('medical_history', e.target.value)}
                className="field"
              />
            </Field>
            <Field label="Current medicines" error={errors.current_medicines}>
              <textarea
                rows={2}
                value={form.current_medicines}
                onChange={(e) => updateField('current_medicines', e.target.value)}
                className="field"
              />
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            <h2 className="text-lg font-medium">Upload documents (OCR)</h2>
            <p className="text-sm text-slate-400">
              Optional — scan a prior prescription, lab report, or discharge note. AI/OCR pre-fills
              symptoms, allergies, medicines, and lab values. Gemini vision for images; Groq for text
              parsing.
            </p>
            <div className="grid gap-4 sm:grid-cols-3">
              <label className="block rounded-xl border border-slate-700 bg-slate-950/50 p-4 text-sm">
                <span className="font-medium text-teal-300">Prescription photo</span>
                <input
                  type="file"
                  accept={DOC_ACCEPT}
                  data-doc-type="prescription"
                  disabled={ocrBusy}
                  onChange={handleOcrUpload}
                  className="mt-2 block w-full text-xs text-slate-400"
                />
              </label>
              <label className="block rounded-xl border border-slate-700 bg-slate-950/50 p-4 text-sm">
                <span className="font-medium text-teal-300">Lab report</span>
                <input
                  type="file"
                  accept={DOC_ACCEPT}
                  data-doc-type="lab"
                  disabled={ocrBusy}
                  onChange={handleOcrUpload}
                  className="mt-2 block w-full text-xs text-slate-400"
                />
              </label>
              <label className="block rounded-xl border border-slate-700 bg-slate-950/50 p-4 text-sm">
                <span className="font-medium text-teal-300">Other medical doc</span>
                <input
                  type="file"
                  accept={DOC_ACCEPT}
                  data-doc-type="general"
                  disabled={ocrBusy}
                  onChange={handleOcrUpload}
                  className="mt-2 block w-full text-xs text-slate-400"
                />
              </label>
            </div>
            {ocrBusy && <p className="text-sm text-teal-300">Running OCR...</p>}
            {uploadQueue.length > 0 && (
              <ul className="text-xs text-slate-400 space-y-1">
                {uploadQueue.map((u, i) => (
                  <li key={`${u.file.name}-${i}`}>
                    ✓ {u.doc_type}: {u.file.name}
                  </li>
                ))}
              </ul>
            )}
            {ocrPreview && (
              <div className="space-y-3 rounded-xl border border-amber-700/30 bg-amber-950/20 p-4 text-sm">
                {(ocrPreview.unavailable_medicines || []).length > 0 && (
                  <div>
                    <p className="font-medium text-amber-300">Unavailable medicines (not in pharmacy)</p>
                    <ul className="mt-1 list-disc pl-5 text-amber-100/90">
                      {ocrPreview.unavailable_medicines.map((m, i) => (
                        <li key={i}>
                          {m.medicine_name} — {m.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {(ocrPreview.lab_items || []).length > 0 && (
                  <div>
                    <p className="font-medium text-teal-300">Lab tests read</p>
                    <ul className="mt-1 space-y-1 text-slate-300">
                      {ocrPreview.lab_items.slice(0, 8).map((t, i) => (
                        <li key={i}>
                          {t.test_name}: {t.value} {t.unit}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {(ocrPreview.unavailable_tests || []).length > 0 && (
                  <div>
                    <p className="font-medium text-amber-300">Unreadable / missing lab lines</p>
                    <ul className="mt-1 list-disc pl-5 text-amber-100/90">
                      {ocrPreview.unavailable_tests.map((t, i) => (
                        <li key={i}>
                          {t.test_name} — {t.reason}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            )}
          </>
        )}

        {step === 4 && (
          <>
            <h2 className="text-lg font-medium">Lifestyle</h2>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Diet">
                <input
                  value={form.diet}
                  onChange={(e) => updateField('diet', e.target.value)}
                  className="field"
                />
              </Field>
              <Field label="Exercise">
                <input
                  value={form.exercise}
                  onChange={(e) => updateField('exercise', e.target.value)}
                  className="field"
                />
              </Field>
              <Field label="Sleep hours" error={errors.sleep_hours}>
                <input
                  type="number"
                  step="0.5"
                  min="0"
                  max="24"
                  value={form.sleep_hours}
                  onChange={(e) => updateField('sleep_hours', e.target.value)}
                  className="field"
                />
              </Field>
              <Field label="Water intake (liters)" error={errors.water_intake_liters}>
                <input
                  type="number"
                  step="0.1"
                  min="0"
                  max="20"
                  value={form.water_intake_liters}
                  onChange={(e) => updateField('water_intake_liters', e.target.value)}
                  className="field"
                />
              </Field>
              <Field label="Smoking" error={errors.smoking}>
                <select
                  value={form.smoking}
                  onChange={(e) => updateField('smoking', e.target.value)}
                  className="field"
                >
                  <option value="no">No</option>
                  <option value="occasional">Occasional</option>
                  <option value="daily">Daily</option>
                </select>
              </Field>
              <Field label="Alcohol" error={errors.alcohol}>
                <select
                  value={form.alcohol}
                  onChange={(e) => updateField('alcohol', e.target.value)}
                  className="field"
                >
                  <option value="no">No</option>
                  <option value="occasional">Occasional</option>
                  <option value="frequent">Frequent</option>
                </select>
              </Field>
              <Field label="Stress level" error={errors.stress_level}>
                <select
                  value={form.stress_level}
                  onChange={(e) => updateField('stress_level', e.target.value)}
                  className="field"
                >
                  <option value="low">Low</option>
                  <option value="moderate">Moderate</option>
                  <option value="high">High</option>
                </select>
              </Field>
            </div>
          </>
        )}

        {step === 5 && (
          <>
            <h2 className="text-lg font-medium">Review</h2>
            <dl className="space-y-2 text-sm">
              <Row label="Patient" value={selectedPatient ? `${selectedPatient.patient_code} - ${selectedPatient.full_name}` : '-'} />
              <Row label="Symptoms" value={form.symptoms} />
              <Row label="Duration" value={form.symptom_duration} />
              <Row label="Allergies" value={form.allergies || 'None reported'} />
              <Row label="Medical history" value={form.medical_history || 'None reported'} />
              <Row label="Current medicines" value={form.current_medicines || 'None reported'} />
              <Row label="Documents" value={uploadQueue.length ? `${uploadQueue.length} file(s) attached` : 'None'} />
              <Row label="Diet" value={form.diet || 'Not provided'} />
              <Row label="Exercise" value={form.exercise || 'Not provided'} />
              <Row label="Sleep" value={form.sleep_hours !== '' ? `${form.sleep_hours} h` : 'n/a'} />
              <Row label="Water" value={form.water_intake_liters !== '' ? `${form.water_intake_liters} L` : 'n/a'} />
              <Row label="Smoking" value={form.smoking} />
              <Row label="Alcohol" value={form.alcohol} />
              <Row label="Stress" value={form.stress_level} />
            </dl>
          </>
        )}

        {message && <p className="text-sm text-red-400">{message}</p>}

        <div className="flex flex-wrap justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={step === 0}
            onClick={() => setStep((s) => Math.max(0, s - 1))}
            className="rounded-lg border border-slate-700 px-4 py-2 text-sm disabled:opacity-40"
          >
            Back
          </button>
          {step < STEPS.length - 1 ? (
            <button
              type="button"
              onClick={nextStep}
              className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400"
            >
              Continue
            </button>
          ) : (
            <button
              type="button"
              disabled={saving}
              onClick={handleSubmit}
              className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
            >
              {saving ? 'Submitting...' : 'Submit interview'}
            </button>
          )}
        </div>
      </section>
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

function Row({ label, value }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3 border-b border-slate-800/80 py-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="text-slate-200 whitespace-pre-wrap">{value}</dd>
    </div>
  )
}

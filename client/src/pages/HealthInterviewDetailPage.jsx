import { useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import {
  analyzeLifestyle,
  createAssignment,
  fetchAssignmentSuggestions,
  fetchHealthInterview,
  fetchLifestyleAnalysis,
  fetchSpecialistRecommendation,
  recommendSpecialist,
  runCareNavigationAgent,
} from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

const bandClass = {
  good: 'bg-teal-500/15 text-teal-300',
  fair: 'bg-amber-500/15 text-amber-300',
  needs_attention: 'bg-rose-500/15 text-rose-300',
}

const priorityClass = {
  routine: 'bg-slate-700 text-slate-200',
  soon: 'bg-amber-500/15 text-amber-300',
  urgent: 'bg-rose-500/15 text-rose-300',
}

function optionalGet(promise) {
  return promise.catch((err) => {
    if (err?.response?.status === 404) return { data: null }
    throw err
  })
}

export default function HealthInterviewDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()
  const { pushToast } = useToast()
  const isAdmin = user?.role === 'admin' || user?.role === 'navigator'
  const canRunAi = ['admin', 'navigator', 'doctor', 'patient'].includes(user?.role)
  const feedbackRef = useRef(null)
  const [interview, setInterview] = useState(null)
  const [analysis, setAnalysis] = useState(null)
  const [recommendation, setRecommendation] = useState(null)
  const [suggestions, setSuggestions] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [analyzing, setAnalyzing] = useState(false)
  const [recommending, setRecommending] = useState(false)
  const [assigningId, setAssigningId] = useState(null)
  const [agentRunning, setAgentRunning] = useState(false)
  const [agentResult, setAgentResult] = useState(null)
  const [confirmDoctorId, setConfirmDoctorId] = useState('')
  const [activeAssignment, setActiveAssignment] = useState(null)
  const [loadingSuggestions, setLoadingSuggestions] = useState(false)

  function showFeedback(kind, text) {
    if (kind === 'error') {
      setError(text)
      setMessage('')
    } else {
      setMessage(text)
      setError('')
    }
    requestAnimationFrame(() => {
      feedbackRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
    })
  }

  async function loadSuggestionsSafe() {
    if (!isAdmin) return null
    setLoadingSuggestions(true)
    try {
      const sug = await fetchAssignmentSuggestions(id)
      const payload = sug?.data ?? null
      setSuggestions(payload)
      return payload
    } catch (err) {
      showFeedback(
        'error',
        err?.response?.data?.message || err.message || 'Could not load suggested doctors',
      )
      return null
    } finally {
      setLoadingSuggestions(false)
    }
  }

  useEffect(() => {
    let active = true
    setLoading(true)
    Promise.all([
      fetchHealthInterview(id),
      optionalGet(fetchLifestyleAnalysis(id)),
      optionalGet(fetchSpecialistRecommendation(id)),
    ])
      .then(async ([interviewRes, analysisRes, recRes]) => {
        if (!active) return
        setInterview(interviewRes?.data?.interview ?? null)
        setAnalysis(analysisRes?.data?.analysis ?? null)
        const rec = recRes?.data?.recommendation ?? null
        setRecommendation(rec)
        setError('')
        if (isAdmin) {
          try {
            const sug = await fetchAssignmentSuggestions(id)
            if (active) setSuggestions(sug?.data ?? null)
          } catch {
            /* suggestions optional until admin clicks load */
          }
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.response?.data?.message || err.message || 'Failed to load interview')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, isAdmin])

  async function handleAnalyze() {
    setAnalyzing(true)
    setError('')
    try {
      const res = await analyzeLifestyle(id)
      setAnalysis(res?.data?.analysis ?? null)
    } catch (err) {
      showFeedback('error', err?.response?.data?.message || err.message || 'Analysis failed')
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleRecommend() {
    setRecommending(true)
    setError('')
    setMessage('')
    try {
      const res = await recommendSpecialist(id)
      setRecommendation(res?.data?.recommendation ?? null)
      if (isAdmin) {
        await loadSuggestionsSafe()
      }
    } catch (err) {
      showFeedback('error', err?.response?.data?.message || err.message || 'Recommendation failed')
    } finally {
      setRecommending(false)
    }
  }

  async function handleLoadSuggestions() {
    await loadSuggestionsSafe()
  }

  async function handleAssign(doctorId) {
    const patientId = String(
      interview?.patient_id || interview?.patient?.id || suggestions?.patient_id || '',
    ).trim()
    const doctor = String(doctorId || '').trim()
    if (!patientId) {
      showFeedback('error', 'Patient id missing on this form — reload the page and try again.')
      return
    }
    if (!doctor) {
      showFeedback('error', 'Select a doctor to assign.')
      return
    }

    setAssigningId(doctor)
    setError('')
    setMessage('')
    try {
      const res = await createAssignment({
        patient_id: patientId,
        doctor_id: doctor,
        health_interview_id: String(id),
        recommended_department:
          recommendation?.department || suggestions?.suggested_department || null,
      })
      const assignment = res?.data?.assignment ?? null
      setActiveAssignment(assignment)
      const ok = `Assigned ${assignment?.doctor_name || 'doctor'} to ${
        assignment?.patient_code || interview?.patient_code || 'patient'
      }`
      showFeedback('ok', ok)
      pushToast({ title: 'Doctor assigned', body: ok, variant: 'success' })
      if (agentResult) {
        setAgentResult((prev) =>
          prev
            ? {
                ...prev,
                assignment,
                needs_confirm: false,
                assign_error: null,
              }
            : prev,
        )
      }
    } catch (err) {
      const detail =
        err?.response?.data?.errors?.doctor_id ||
        err?.response?.data?.errors?.patient_id ||
        err?.response?.data?.message ||
        err.message ||
        'Assign failed'
      showFeedback('error', detail)
      pushToast({ title: 'Assign failed', body: String(detail), variant: 'error' })
    } finally {
      setAssigningId(null)
    }
  }

  async function handleRunAgent(withConfirm = false) {
    setAgentRunning(true)
    setError('')
    setMessage('')
    try {
      const payload = {}
      if (withConfirm && confirmDoctorId) {
        payload.confirm_doctor_id = String(confirmDoctorId)
      }
      const res = await runCareNavigationAgent(id, payload)
      const data = res?.data ?? null
      setAgentResult(data)
      if (data?.lifestyle) setAnalysis(data.lifestyle)
      if (data?.recommendation) setRecommendation(data.recommendation)
      if (data?.suggestions) setSuggestions(data.suggestions)
      if (data?.draft_assignment?.doctor_id && !confirmDoctorId) {
        setConfirmDoctorId(String(data.draft_assignment.doctor_id))
      }
      if (data?.assignment) {
        setActiveAssignment(data.assignment)
        const ok = `Agent assigned ${data.assignment.doctor_name || 'doctor'} (human confirmed).`
        showFeedback('ok', ok)
        pushToast({ title: 'Doctor assigned', body: ok, variant: 'success' })
      } else if (data?.assign_error) {
        showFeedback('error', data.assign_error)
        pushToast({ title: 'Assign failed', body: data.assign_error, variant: 'error' })
      }
    } catch (err) {
      showFeedback('error', err?.response?.data?.message || err.message || 'Care agent failed')
    } finally {
      setAgentRunning(false)
    }
  }

  if (loading) {
    return <main className="mx-auto max-w-3xl px-6 py-10 text-slate-400">Loading...</main>
  }

  if (!interview) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <p className="text-red-400">{error || 'Interview not found'}</p>
        <Link to="/app/health-interviews" className="mt-4 inline-block text-teal-400 hover:underline">
          ← Back
        </Link>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Symptom form detail</h1>
          <p className="mt-2 text-slate-400">
            Full intake submitted by the patient — readable for every role.
          </p>
          <Link
            to="/app/health-interviews"
            className="mt-2 inline-block text-sm text-teal-400 hover:underline"
          >
            ← Back to symptom forms
          </Link>
        </div>
        {canRunAi && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleAnalyze}
              disabled={analyzing}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:border-teal-500 disabled:opacity-60"
            >
              {analyzing ? 'Analyzing...' : analysis ? 'Re-run lifestyle' : 'Run lifestyle analysis'}
            </button>
            <button
              type="button"
              onClick={handleRecommend}
              disabled={recommending}
              className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
            >
              {recommending
                ? 'Recommending...'
                : recommendation
                  ? 'Re-run specialist recommendation'
                  : 'Get specialist recommendation'}
            </button>
          </div>
        )}
      </div>

      <div ref={feedbackRef} className="rounded-xl border border-amber-700/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
        {interview.disclaimer}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-teal-500/40 bg-teal-500/10 px-4 py-3 text-sm text-teal-100">
          {message}
        </div>
      )}
      {(activeAssignment || agentResult?.assignment) && (
        <div className="rounded-xl border border-teal-500/30 bg-teal-500/5 px-4 py-3 text-sm text-teal-100">
          Active assignment:{' '}
          <strong>
            {(activeAssignment || agentResult.assignment)?.doctor_name || 'Doctor'}
          </strong>
          {(activeAssignment || agentResult.assignment)?.recommended_department
            ? ` · ${(activeAssignment || agentResult.assignment).recommended_department}`
            : ''}
        </div>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-slate-300">Patient</h2>
          <span className="rounded bg-teal-500/15 px-2 py-0.5 text-xs capitalize text-teal-300">
            {interview.status}
          </span>
        </div>
        <dl className="space-y-0">
          <Row label="Name" value={interview.patient?.full_name || interview.patient_name} />
          <Row label="Patient code" value={interview.patient?.patient_code || interview.patient_code} />
          <Row label="Email" value={interview.patient?.email || '—'} />
          <Row label="Phone" value={interview.patient?.phone || '—'} />
          <Row label="Date of birth" value={interview.patient?.date_of_birth || '—'} />
          <Row label="Gender" value={interview.patient?.gender || '—'} />
          <Row label="Blood group" value={interview.patient?.blood_group || '—'} />
          <Row label="Address" value={interview.patient?.address || '—'} />
          <Row label="Profile allergies" value={interview.patient?.allergies || '—'} />
          <Row label="Profile history" value={interview.patient?.medical_history || '—'} />
        </dl>
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-3 text-sm">
        <h2 className="text-sm font-medium text-slate-300">Symptoms & intake (patient entered)</h2>
        <dl className="space-y-0">
          <Row label="Symptoms" value={interview.symptoms} />
          <Row label="Duration" value={interview.symptom_duration} />
          <Row label="Allergies" value={interview.allergies} />
          <Row label="Medical history" value={interview.medical_history} />
          <Row label="Current medicines" value={interview.current_medicines} />
          <Row label="Diet" value={interview.diet} />
          <Row label="Exercise" value={interview.exercise} />
          <Row
            label="Sleep"
            value={interview.sleep_hours != null ? `${interview.sleep_hours} h` : 'n/a'}
          />
          <Row
            label="Water"
            value={
              interview.water_intake_liters != null ? `${interview.water_intake_liters} L` : 'n/a'
            }
          />
          <Row label="Smoking" value={interview.smoking} />
          <Row label="Alcohol" value={interview.alcohol} />
          <Row label="Stress" value={interview.stress_level} />
          <Row label="Submitted" value={formatWhen(interview.created_at)} />
          <Row label="Last updated" value={formatWhen(interview.updated_at)} />
        </dl>
        {interview.coordinator_summary && (
          <div className="mt-4 rounded-xl border border-slate-800 bg-slate-950/50 p-4">
            <p className="text-xs uppercase tracking-wide text-slate-500">Coordinator summary</p>
            <p className="mt-2 whitespace-pre-wrap text-sm text-slate-300">
              {interview.coordinator_summary}
            </p>
          </div>
        )}
      </section>

      {isAdmin && (
      <section className="space-y-4 rounded-2xl border border-teal-500/30 bg-teal-500/5 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-medium text-teal-200">Care Navigation Agent</h2>
            <p className="mt-1 text-xs text-slate-400">
              One run: lifestyle → department → doctor match → human confirm → slot hints.
            </p>
          </div>
          <button
            type="button"
            onClick={() => handleRunAgent(false)}
            disabled={agentRunning}
            className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
          >
            {agentRunning ? 'Running agent…' : 'Run Care Agent'}
          </button>
        </div>

        {agentResult?.progress && (
          <div>
            <div className="mb-1 flex justify-between text-xs text-slate-400">
              <span>
                {agentResult.progress.completed_steps}/{agentResult.progress.total_steps} steps
              </span>
              <span>{agentResult.progress.percent}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full bg-teal-400 transition-all"
                style={{ width: `${agentResult.progress.percent}%` }}
              />
            </div>
          </div>
        )}

        {agentResult?.steps?.length > 0 && (
          <ol className="space-y-2">
            {agentResult.steps.map((step) => (
              <li
                key={step.id}
                className="rounded-xl border border-slate-800 bg-slate-950/40 px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-slate-200">{step.label}</span>
                  <span
                    className={`text-xs uppercase tracking-wide ${
                      step.status === 'done'
                        ? 'text-teal-300'
                        : step.status === 'needs_confirm' || step.status === 'waiting_admin'
                          ? 'text-amber-300'
                          : step.status === 'error'
                            ? 'text-rose-300'
                            : 'text-slate-500'
                    }`}
                  >
                    {step.status}
                  </span>
                </div>
                {step.detail?.department && (
                  <p className="mt-1 text-xs text-slate-400">
                    {step.detail.department}
                    {step.detail.source ? ` · ${step.detail.source}` : ''}
                  </p>
                )}
                {step.detail?.message && (
                  <p className="mt-1 text-xs text-slate-500">{step.detail.message}</p>
                )}
              </li>
            ))}
          </ol>
        )}

        {isAdmin &&
          agentResult &&
          !agentResult.assignment &&
          !activeAssignment &&
          ((agentResult.suggestions?.suggested_doctors?.length || 0) > 0 ||
            (suggestions?.suggested_doctors?.length || 0) > 0) && (
          <div className="flex flex-wrap items-end gap-3 border-t border-slate-800 pt-3">
            <label className="text-sm">
              <span className="text-slate-400">Confirm doctor</span>
              <select
                value={confirmDoctorId}
                onChange={(e) => setConfirmDoctorId(e.target.value)}
                className="mt-1 block min-w-[16rem] rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              >
                <option value="">Select…</option>
                {(
                  agentResult?.suggestions?.suggested_doctors ||
                  suggestions?.suggested_doctors ||
                  []
                ).map((doc) => (
                  <option key={doc.id} value={doc.id} disabled={!doc.has_login}>
                    {doc.full_name} ({doc.department})
                    {!doc.has_login ? ' — no login' : ''}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => handleRunAgent(true)}
              disabled={agentRunning || !confirmDoctorId}
              className="rounded-lg border border-teal-500/50 px-4 py-2 text-sm text-teal-200 hover:bg-teal-500/10 disabled:opacity-60"
            >
              Confirm assignment + refresh slots
            </button>
          </div>
        )}

        {agentResult?.slot_hints?.length > 0 && (
          <div className="text-sm text-slate-300">
            <p className="text-xs uppercase tracking-wide text-slate-500">Slot hints</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {agentResult.slot_hints.map((s) => {
                const doctorId =
                  agentResult.assignment?.doctor_id ||
                  agentResult.draft_assignment?.doctor_id ||
                  ''
                const slot = encodeURIComponent(s.start || '')
                const date = (s.start || '').slice(0, 10)
                const href = doctorId
                  ? `/app/appointments/book?doctor_id=${doctorId}&date=${date}&scheduled_at=${slot}`
                  : `/app/appointments/book?date=${date}&scheduled_at=${slot}`
                return (
                  <Link
                    key={s.start}
                    to={href}
                    className="rounded-lg border border-slate-700 px-2 py-1 text-xs text-teal-300 hover:border-teal-500/50 hover:bg-teal-500/10"
                  >
                    {s.label || s.start}
                  </Link>
                )
              })}
            </div>
            <Link
              to={`/app/appointments/book?doctor_id=${
                agentResult.assignment?.doctor_id ||
                agentResult.draft_assignment?.doctor_id ||
                ''
              }`}
              className="mt-2 inline-block text-xs text-teal-400 hover:underline"
            >
              Book a visit →
            </Link>
          </div>
        )}

        {agentResult?.disclaimer && (
          <p className="text-xs text-amber-200/80">{agentResult.disclaimer}</p>
        )}
      </section>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-slate-300">Lifestyle</h2>
          {analysis && (
            <span
              className={`rounded px-2 py-0.5 text-xs ${bandClass[analysis.overall_band] || bandClass.fair}`}
            >
              {analysis.overall_score}/100 · {analysis.overall_band.replace('_', ' ')}
            </span>
          )}
        </div>
        {!analysis && (
          <p className="text-sm text-slate-500">No lifestyle analysis yet.</p>
        )}
        {analysis && (
          <div className="grid gap-3 sm:grid-cols-2">
            {analysis.factors.map((factor) => (
              <article key={factor.key} className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-medium text-slate-200">{factor.label}</h3>
                  <span className={`rounded px-2 py-0.5 text-xs ${bandClass[factor.band]}`}>
                    {factor.score}
                  </span>
                </div>
                <div className="mt-3 h-2 overflow-hidden rounded bg-slate-800">
                  <div className="h-full rounded bg-teal-500" style={{ width: `${factor.score}%` }} />
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-400">{factor.note}</p>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
        <h2 className="text-sm font-medium text-slate-300">Suggested department</h2>
        {!recommendation && (
          <p className="text-sm text-slate-500">
            No recommendation yet. This suggests a medical{' '}
            <strong className="font-medium text-slate-300">department</strong> only — never a disease
            diagnosis.
          </p>
        )}
        {recommendation && (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <article className="rounded-xl border border-teal-500/30 bg-teal-500/5 p-4">
                <p className="text-xs uppercase tracking-wide text-teal-400">Department</p>
                <p className="mt-2 text-xl font-semibold text-slate-100">{recommendation.department}</p>
              </article>
              <article className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                <p className="text-xs uppercase tracking-wide text-slate-400">Priority</p>
                <p className="mt-2">
                  <span
                    className={`rounded px-2 py-1 text-sm ${priorityClass[recommendation.priority] || priorityClass.soon}`}
                  >
                    {recommendation.priority}
                  </span>
                </p>
                <p className="mt-3 text-xs text-slate-500">Source: {recommendation.source}</p>
              </article>
            </div>
            <div>
              <p className="text-xs uppercase tracking-wide text-slate-400">Reason</p>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">{recommendation.reason}</p>
            </div>
            <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
              {recommendation.disclaimer}
            </div>
          </>
        )}
      </section>

      {isAdmin && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-medium text-slate-300">Assign doctor</h2>
              <p className="mt-1 text-xs text-slate-500">
                Suggested from the recommended department (symptoms → specialist guidance).
              </p>
            </div>
            <button
              type="button"
              onClick={handleLoadSuggestions}
              disabled={loadingSuggestions}
              className="rounded-lg border border-teal-500/40 px-3 py-1.5 text-sm text-teal-300 disabled:opacity-60"
            >
              {loadingSuggestions ? 'Loading…' : 'Load suggested doctors'}
            </button>
          </div>
          {suggestions?.suggested_department && (
            <p className="text-sm text-slate-400">
              Matching department:{' '}
              <span className="text-teal-300">{suggestions.suggested_department}</span>
            </p>
          )}
          <div className="space-y-2">
            {(suggestions?.suggested_doctors || []).map((doc) => (
              <div
                key={doc.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3"
              >
                <div>
                  <p className="font-medium text-slate-100">
                    {doc.full_name}{' '}
                    <span className="font-mono text-xs text-teal-300">{doc.doctor_code}</span>
                  </p>
                  <p className="text-xs text-slate-500">
                    {doc.department} · {doc.specialization} · ₹{doc.consultation_fee}
                  </p>
                  {!doc.has_login && (
                    <p className="mt-1 text-xs text-amber-300">
                      No login linked — create doctor with password before assigning.
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={assigningId === doc.id || !doc.has_login}
                  onClick={() => handleAssign(doc.id)}
                  className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-medium text-slate-950 disabled:opacity-60"
                >
                  {assigningId === doc.id ? 'Assigning…' : doc.has_login ? 'Assign' : 'No login'}
                </button>
              </div>
            ))}
            {suggestions && (suggestions.suggested_doctors || []).length === 0 && (
              <p className="text-sm text-slate-500">No active doctors found. Create doctors first.</p>
            )}
          </div>
        </section>
      )}
    </main>
  )
}

function formatWhen(value) {
  if (!value) return '—'
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return String(value)
  }
}

function Row({ label, value }) {
  return (
    <div className="grid grid-cols-[150px_1fr] gap-3 border-b border-slate-800/70 py-2">
      <dt className="text-slate-500">{label}</dt>
      <dd className="whitespace-pre-wrap text-slate-200">{value || '—'}</dd>
    </div>
  )
}

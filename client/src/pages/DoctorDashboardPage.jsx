import Icon from '../components/Icon'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  fetchDoctorDashboard,
  fetchDoctorPatientWorkspace,
  markAppointmentNoShow,
  regenerateDoctorBriefing,
} from '../api/client'
import GlassLoader from '../components/GlassLoader'
import VisitAttendanceModal from '../components/VisitAttendanceModal'
import SuggestDoctorModal from '../components/SuggestDoctorModal'
import PageNextStep from '../components/PageNextStep'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

function formatWhen(value) {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return value
  }
}

export default function DoctorDashboardPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [overview, setOverview] = useState(null)
  const [workspace, setWorkspace] = useState(null)
  const [selectedPatientId, setSelectedPatientId] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingWorkspace, setLoadingWorkspace] = useState(false)
  const [attendAppt, setAttendAppt] = useState(null)
  const [briefingBusy, setBriefingBusy] = useState(false)
  const [suggestOpen, setSuggestOpen] = useState(false)
  const briefingAutoFor = useRef(null)

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchDoctorDashboard()
      .then((res) => {
        if (!active) return
        setOverview(res?.data ?? null)
        setError('')
        try {
          const remembered = sessionStorage.getItem('cp_doctor_selected_patient')
          if (remembered) {
            setSelectedPatientId(remembered)
            sessionStorage.removeItem('cp_doctor_selected_patient')
          }
        } catch {
          /* ignore */
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.response?.data?.message || err.message || 'Failed to load doctor dashboard')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!selectedPatientId) {
      setWorkspace(null)
      return
    }
    let active = true
    setLoadingWorkspace(true)
    fetchDoctorPatientWorkspace(selectedPatientId)
      .then((res) => {
        if (active) {
          setWorkspace(res?.data ?? null)
          setError('')
        }
      })
      .catch((err) => {
        if (active) {
          setWorkspace(null)
          setError(err?.response?.data?.message || err.message || 'Failed to load patient workspace')
        }
      })
      .finally(() => {
        if (active) setLoadingWorkspace(false)
      })
    return () => {
      active = false
    }
  }, [selectedPatientId])

  useEffect(() => {
    if (selectedPatientId || !overview) return
    const today = overview.today_appointments || []
    const upcoming = overview.upcoming_appointments || []
    const all = [...today, ...upcoming]
    const nextScheduled =
      today.find((a) => a.status === 'scheduled') ||
      all.find((a) => a.status === 'scheduled') ||
      all[0]
    if (nextScheduled?.patient_id) {
      setSelectedPatientId(nextScheduled.patient_id)
    }
  }, [overview, selectedPatientId])

  const guidedAction = useMemo(() => {
    if (!workspace) return null
    const scheduled = (workspace.appointments || []).find((a) => a.status === 'scheduled')
    const draftRx = (workspace.prescriptions || []).find((rx) => rx.status === 'draft')
    const hasIssued = (workspace.prescriptions || []).some((rx) => rx.status === 'issued')
    const completedVisit = (workspace.appointments || []).find((a) => a.status === 'completed')

    if (draftRx) {
      return {
        title: 'Issue draft prescription',
        hint: 'Finish and issue — medicine reminders auto-create',
        to: `/app/prescriptions/${draftRx.id}`,
        icon: '💊',
      }
    }
    if (scheduled) {
      return {
        title: `Next: ${scheduled.patient_name || workspace.patient.full_name}`,
        hint: 'Mark visit attended, then continue to Rx',
        action: 'attend',
        appt: scheduled,
        icon: '🏥',
      }
    }
    if (completedVisit && !hasIssued) {
      return {
        title: 'Issue prescription',
        hint: 'Visit completed — create and issue medicines',
        to: `/app/prescriptions/new?patient_id=${workspace.patient.id}&from=visit`,
        icon: '💊',
      }
    }
    return null
  }, [workspace])

  const schedule = useMemo(() => {
    const today = overview?.today_appointments || []
    const upcoming = overview?.upcoming_appointments || []
    const map = new Map()
    ;[...today, ...upcoming].forEach((a) => map.set(a.id, a))
    return Array.from(map.values()).sort(
      (a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at),
    )
  }, [overview])

  async function refreshOverview() {
    const res = await fetchDoctorDashboard()
    setOverview(res?.data ?? null)
  }

  async function markAppt(id, action) {
    setError('')
    try {
      await markAppointmentNoShow(id)
      await refreshOverview()
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not update appointment')
    }
  }

  async function refreshBriefing() {
    if (!selectedPatientId) return
    setBriefingBusy(true)
    setError('')
    try {
      const res = await regenerateDoctorBriefing(selectedPatientId)
      const summary = res?.data?.ai_summary
      if (summary) {
        setWorkspace((prev) => (prev ? { ...prev, ai_summary: summary } : prev))
      }
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not refresh AI briefing')
    } finally {
      setBriefingBusy(false)
    }
  }

  useEffect(() => {
    if (!workspace?.patient?.id || briefingBusy) return
    if (user?.role !== 'doctor') return
    const pid = workspace.patient.id
    if (briefingAutoFor.current === pid) return
    const src = workspace.ai_summary?.source
    if (src && src !== 'rules') {
      briefingAutoFor.current = pid
      return
    }
    briefingAutoFor.current = pid
    refreshBriefing()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace?.patient?.id, user?.role])

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-10">
        <GlassLoader variant="page" label="Loading doctor desk…" />
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Doctor desk</h1>
        <p className="mt-1 text-sm text-slate-400">
          {overview?.doctor
            ? `${overview.doctor.full_name} · ${overview.doctor.department}`
            : 'Clinical workspace'}
          {user?.role ? ` · ${user.role}` : ''}
          {user?.role !== 'doctor' ? ' (admin preview)' : ''}
        </p>
      </div>

      {overview?.disclaimer && (
        <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
          {overview.disclaimer}
        </div>
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      <PageNextStep variant="inline" showSecondary={false} />

      {guidedAction && (
        <section className="cp-guided-action-strip">
          <div>
            <p className="text-sm font-semibold text-teal-300">
              <Icon name={guidedAction.icon} size={16} className="cp-inline-icon" />{guidedAction.title}
            </p>
            <p className="text-xs text-slate-400">{guidedAction.hint}</p>
          </div>
          {guidedAction.to && (
            <Link
              to={guidedAction.to}
              className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400"
            >
              Continue →
            </Link>
          )}
          {guidedAction.action === 'attend' && guidedAction.appt && (
            <button
              type="button"
              onClick={() => setAttendAppt(guidedAction.appt)}
              className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400"
            >
              Patient attended →
            </button>
          )}
        </section>
      )}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(overview?.stats || []).map((stat) => (
          <article key={stat.key} className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="text-sm text-slate-400">{stat.label}</p>
            <p className="mt-2 text-2xl font-semibold text-teal-300">{stat.value}</p>
          </article>
        ))}
      </section>

      <div className="grid gap-6 lg:grid-cols-[340px_1fr]">
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <h2 className="text-sm font-medium text-slate-300">Schedule</h2>
          <div className="mt-4 space-y-3">
            {!loading && schedule.length === 0 && (
              <p className="text-sm text-slate-500">No appointments in schedule.</p>
            )}
            {schedule.map((appt) => (
              <div
                key={appt.id}
                className={`rounded-xl border px-4 py-3 ${
                  selectedPatientId === appt.patient_id
                    ? 'border-teal-500/50 bg-teal-500/10'
                    : 'border-slate-800 bg-slate-950/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedPatientId(appt.patient_id)}
                  className="w-full text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-xs text-teal-300">{appt.appointment_number}</p>
                    <span className="text-xs text-slate-500">
                      {appt.status === 'no_show' ? 'not attended' : appt.status}
                    </span>
                  </div>
                  <p className="mt-1 text-sm text-slate-100">{appt.patient_name}</p>
                  <p className="mt-1 text-xs text-slate-500">{formatWhen(appt.scheduled_at)}</p>
                </button>
                {appt.status === 'scheduled' && (
                  <div className="mt-2 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setAttendAppt(appt)}
                      className="text-xs text-teal-400 hover:underline"
                    >
                      Patient attended
                    </button>
                    <button
                      type="button"
                      onClick={() => markAppt(appt.id, 'no_show')}
                      className="text-xs text-amber-300 hover:underline"
                    >
                      Not attended
                    </button>
                  </div>
                )}
                {appt.status === 'completed' && appt.suggested_revisit_on && (
                  <p className="mt-2 text-xs text-rose-400">Revisit {appt.suggested_revisit_on}</p>
                )}
              </div>
            ))}
          </div>

          <h2 className="mt-6 text-sm font-medium text-slate-300">Assigned patients</h2>
          <div className="mt-3 space-y-2">
            {!loading && (overview?.assigned_patients || []).length === 0 && (
              <p className="text-sm text-slate-500">No patients assigned yet.</p>
            )}
            {(overview?.assigned_patients || []).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelectedPatientId(p.id)}
                className={`w-full rounded-xl border px-4 py-3 text-left transition ${
                  selectedPatientId === p.id
                    ? 'border-teal-500/50 bg-teal-500/10'
                    : 'border-slate-800 bg-slate-950/50 hover:border-slate-600'
                }`}
              >
                <p className="font-mono text-xs text-teal-300">{p.patient_code}</p>
                <p className="mt-1 text-sm text-slate-100">{p.full_name}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {p.recommended_department || 'Assigned'}
                </p>
              </button>
            ))}
          </div>
        </section>

        <section className="space-y-6">
          {!selectedPatientId && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-sm text-slate-500">
              Select a patient from the schedule or assigned list to view symptoms, intake details,
              AI briefing, and care actions.
            </div>
          )}

          {loadingWorkspace && <GlassLoader variant="list" label="Loading patient workspace…" />}

          {workspace && !loadingWorkspace && (
            <>
              <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-medium">{workspace.patient.full_name}</h2>
                    <p className="text-sm text-slate-400">
                      {workspace.patient.patient_code}
                      {workspace.patient.blood_group
                        ? ` · Blood ${workspace.patient.blood_group}`
                        : ''}
                      {workspace.patient.gender ? ` · ${workspace.patient.gender}` : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-3 text-sm">
                    <button
                      type="button"
                      onClick={() => setSuggestOpen(true)}
                      className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400"
                    >
                      {t('suggestDoctor')}
                    </button>
                    <Link
                      to={`/app/patients/${workspace.patient.id}`}
                      className="text-teal-400 hover:underline"
                    >
                      Full patient record →
                    </Link>
                    <Link
                      to={`/app/health-interviews?patient_id=${workspace.patient.id}`}
                      className="text-teal-400 hover:underline"
                    >
                      All symptom forms →
                    </Link>
                  </div>
                </div>
                <div className="grid gap-3 sm:grid-cols-2 text-sm">
                  <Detail label="Phone" value={workspace.patient.phone || '-'} />
                  <Detail label="Email" value={workspace.patient.email || '-'} />
                  <Detail label="Date of birth" value={workspace.patient.date_of_birth || '-'} />
                  <Detail label="Address" value={workspace.patient.address || '-'} />
                  <Detail label="Allergies" value={workspace.patient.allergies || 'None reported'} />
                  <Detail
                    label="Medical history"
                    value={workspace.patient.medical_history || 'None reported'}
                  />
                </div>
              </article>

              <article className="rounded-2xl border border-teal-500/40 bg-teal-500/5 p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-semibold uppercase tracking-wide text-teal-300">
                    Latest symptoms & intake
                  </h2>
                  {workspace.latest_interview?.id && (
                    <Link
                      to={`/app/health-interviews/${workspace.latest_interview.id}`}
                      className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400"
                    >
                      Open full form →
                    </Link>
                  )}
                </div>
                {!workspace.latest_interview && (
                  <p className="text-sm text-slate-500">No symptom form submitted yet.</p>
                )}
                {workspace.latest_interview && (
                  <>
                    <div className="rounded-xl border border-slate-800 bg-slate-950/50 p-4">
                      <p className="text-xs uppercase tracking-wide text-slate-500">Symptoms</p>
                      <p className="mt-2 text-base leading-relaxed text-slate-100">
                        {workspace.latest_interview.symptoms}
                      </p>
                      <p className="mt-2 text-xs text-slate-500">
                        Duration: {workspace.latest_interview.symptom_duration || '-'}
                        {workspace.latest_interview.created_at
                          ? ` · ${formatWhen(workspace.latest_interview.created_at)}`
                          : ''}
                        {workspace.latest_interview.status
                          ? ` · ${workspace.latest_interview.status}`
                          : ''}
                      </p>
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2 text-sm">
                      <Detail
                        label="Allergies (intake)"
                        value={workspace.latest_interview.allergies || '-'}
                      />
                      <Detail
                        label="Current medicines"
                        value={workspace.latest_interview.current_medicines || '-'}
                      />
                      <Detail
                        label="Medical history (intake)"
                        value={workspace.latest_interview.medical_history || '-'}
                      />
                      <Detail
                        label="Stress"
                        value={workspace.latest_interview.stress_level || '-'}
                      />
                      <Detail label="Diet" value={workspace.latest_interview.diet || '-'} />
                      <Detail label="Exercise" value={workspace.latest_interview.exercise || '-'} />
                      <Detail
                        label="Sleep"
                        value={
                          workspace.latest_interview.sleep_hours != null
                            ? `${workspace.latest_interview.sleep_hours} h`
                            : '-'
                        }
                      />
                      <Detail
                        label="Water"
                        value={
                          workspace.latest_interview.water_intake_liters != null
                            ? `${workspace.latest_interview.water_intake_liters} L`
                            : '-'
                        }
                      />
                      <Detail label="Smoking" value={workspace.latest_interview.smoking || '-'} />
                      <Detail label="Alcohol" value={workspace.latest_interview.alcohol || '-'} />
                    </div>
                    {workspace.lifestyle_analysis && (
                      <div className="rounded-xl border border-slate-800 bg-slate-950/40 px-4 py-3 text-sm">
                        <p className="text-teal-300">
                          Lifestyle score: {workspace.lifestyle_analysis.overall_score}/100 ·{' '}
                          {String(workspace.lifestyle_analysis.overall_band || '').replace(
                            '_',
                            ' ',
                          )}
                          {workspace.lifestyle_analysis.source
                            ? ` · ${workspace.lifestyle_analysis.source}`
                            : ''}
                        </p>
                        {workspace.lifestyle_analysis.summary_text && (
                          <p className="mt-2 text-slate-400 line-clamp-3">
                            {workspace.lifestyle_analysis.summary_text}
                          </p>
                        )}
                      </div>
                    )}
                  </>
                )}
              </article>

              {(workspace.recent_interviews || []).length > 1 && (
                <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-3">
                  <h2 className="text-sm font-medium text-slate-300">Earlier symptom forms</h2>
                  <div className="space-y-2">
                    {workspace.recent_interviews.slice(1).map((iv) => (
                      <Link
                        key={iv.id}
                        to={`/app/health-interviews/${iv.id}`}
                        className="block rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3 hover:border-teal-500/40"
                      >
                        <p className="text-sm text-slate-200 line-clamp-2">{iv.symptoms}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {iv.symptom_duration || '-'} · {formatWhen(iv.created_at)}
                        </p>
                      </Link>
                    ))}
                  </div>
                </article>
              )}

              <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-medium text-slate-300">AI briefing</h2>
                  <button
                    type="button"
                    onClick={refreshBriefing}
                    disabled={briefingBusy}
                    className="rounded-lg border border-teal-500/40 px-3 py-1.5 text-xs text-teal-200 hover:bg-teal-500/10 disabled:opacity-60"
                  >
                    {briefingBusy ? 'Generating...' : 'Refresh with Gemini'}
                  </button>
                </div>
                <p className="text-xs uppercase tracking-wide text-teal-400">
                  {workspace.ai_summary.headline}
                  {workspace.ai_summary.source ? ` · ${workspace.ai_summary.source}` : ''}
                </p>
                <p className="text-sm leading-relaxed text-slate-300 whitespace-pre-wrap">
                  {workspace.ai_summary.text}
                </p>
                <ul className="space-y-1 text-sm text-slate-400">
                  {workspace.ai_summary.bullets.map((b, idx) => (
                    <li key={idx}>- {b}</li>
                  ))}
                </ul>
                {workspace.specialist_recommendation && (
                  <div className="rounded-xl border border-teal-500/20 bg-teal-500/5 p-4 text-sm">
                    <p className="text-teal-300">
                      Suggested department: {workspace.specialist_recommendation.department}
                    </p>
                    <p className="mt-1 text-slate-400">
                      Priority: {workspace.specialist_recommendation.priority}
                    </p>
                    {workspace.specialist_recommendation.reason && (
                      <p className="mt-2 text-slate-400">
                        {workspace.specialist_recommendation.reason}
                      </p>
                    )}
                  </div>
                )}
                <p className="text-xs text-amber-200/90">{workspace.ai_summary.disclaimer}</p>
              </article>

              <div className="grid gap-6 md:grid-cols-2">
                <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-medium text-slate-300">Reports</h2>
                    <Link to="/app/reports" className="text-xs text-teal-400 hover:underline">
                      {t('uploadLab')} →
                    </Link>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">
                    {workspace.prior_reports_unlocked
                      ? t('priorReportsUnlocked')
                      : t('priorReportsLocked')}
                  </p>
                  <div className="mt-4 space-y-3">
                    {(workspace.reports || []).length === 0 && (
                      <p className="text-sm text-slate-500">No reports uploaded yet.</p>
                    )}
                    {(workspace.reports || []).map((r) => (
                      <div key={r.id} className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2">
                        <p className="text-sm text-slate-200">{r.title}</p>
                        <p className="text-xs text-slate-500">{r.status} · {r.created_at}</p>
                        {r.summary_text && (
                          <p className="mt-2 text-xs text-slate-400 line-clamp-3">{r.summary_text}</p>
                        )}
                      </div>
                    ))}
                  </div>
                </article>

                <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-medium text-slate-300">Prescription</h2>
                    <Link
                      to={`/app/prescriptions/new?patient_id=${workspace.patient.id}`}
                      className="text-xs text-teal-400 hover:underline"
                    >
                      New →
                    </Link>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Issue medicines for this patient</p>
                  <div className="mt-4 space-y-3">
                    {(workspace.prescriptions || []).length === 0 && (
                      <p className="text-sm text-slate-500">No prescriptions issued yet.</p>
                    )}
                    {(workspace.prescriptions || []).map((rx) => (
                      <Link
                        key={rx.id}
                        to={`/app/prescriptions/${rx.id}`}
                        className="block rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 hover:border-teal-500/40"
                      >
                        <p className="font-mono text-xs text-teal-300">{rx.prescription_number}</p>
                        <p className="text-xs text-slate-500">{rx.status} · {rx.created_at}</p>
                      </Link>
                    ))}
                  </div>
                </article>
              </div>
            </>
          )}
        </section>
      </div>

      {attendAppt && (
        <VisitAttendanceModal
          appointment={attendAppt}
          onClose={() => setAttendAppt(null)}
          onSaved={(appt, opts) => {
            refreshOverview()
            if (opts?.continueToRx && appt?.patient_id) {
              navigate(`/app/prescriptions/new?patient_id=${appt.patient_id}&from=visit`)
            }
          }}
        />
      )}

      {suggestOpen && workspace?.patient && (
        <SuggestDoctorModal
          patient={workspace.patient}
          sourceAppointment={(workspace.appointments || []).find((a) => a.status === 'completed')}
          onClose={() => setSuggestOpen(false)}
          onDone={() => {
            refreshOverview()
            if (selectedPatientId) {
              fetchDoctorPatientWorkspace(selectedPatientId).then((res) =>
                setWorkspace(res?.data ?? null),
              )
            }
          }}
        />
      )}
    </main>
  )
}

function Detail({ label, value }) {
  return (
    <div className="rounded-lg border border-slate-800/80 bg-slate-950/40 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-slate-200 whitespace-pre-wrap">{value}</p>
    </div>
  )
}

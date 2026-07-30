import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  fetchDoctorDashboard,
  fetchDoctorPatientWorkspace,
  markAppointmentNoShow,
  regenerateDoctorBriefing,
} from '../api/client'
import VisitAttendanceModal from '../components/VisitAttendanceModal'
import { useAuth } from '../context/AuthContext'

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
  const [overview, setOverview] = useState(null)
  const [workspace, setWorkspace] = useState(null)
  const [selectedPatientId, setSelectedPatientId] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [loadingWorkspace, setLoadingWorkspace] = useState(false)
  const [attendAppt, setAttendAppt] = useState(null)
  const [briefingBusy, setBriefingBusy] = useState(false)

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchDoctorDashboard()
      .then((res) => {
        if (!active) return
        setOverview(res?.data ?? null)
        setError('')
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

  if (loading) {
    return <main className="mx-auto max-w-6xl px-6 py-10 text-slate-400">Loading desk…</main>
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
            {schedule.length === 0 && (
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
            {(overview?.assigned_patients || []).length === 0 && (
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
              Select a patient from the schedule or assigned list to open AI summary, reports, and
              prescription panels.
            </div>
          )}

          {loadingWorkspace && (
            <div className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 text-sm text-slate-500">
              Loading patient workspace...
            </div>
          )}

          {workspace && !loadingWorkspace && (
            <>
              <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-medium">{workspace.patient.full_name}</h2>
                    <p className="text-sm text-slate-400">
                      {workspace.patient.patient_code} · {workspace.patient.blood_group || 'blood n/a'}
                    </p>
                  </div>
                  <Link
                    to={`/app/patients/${workspace.patient.id}`}
                    className="text-sm text-teal-400 hover:underline"
                  >
                    Open patient record →
                  </Link>
                </div>
              </article>

              <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-medium text-slate-300">AI briefing</h2>
                  <button
                    type="button"
                    onClick={refreshBriefing}
                    disabled={briefingBusy}
                    className="rounded-lg border border-teal-500/40 px-3 py-1.5 text-xs text-teal-200 hover:bg-teal-500/10 disabled:opacity-60"
                  >
                    {briefingBusy ? 'Generating…' : 'Refresh with Gemini'}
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
                    <li key={idx}>• {b}</li>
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
                  </div>
                )}
                <p className="text-xs text-amber-200/90">{workspace.ai_summary.disclaimer}</p>
              </article>

              <div className="grid gap-6 md:grid-cols-2">
                <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-sm font-medium text-slate-300">Reports</h2>
                    <Link to="/app/reports" className="text-xs text-teal-400 hover:underline">
                      Upload →
                    </Link>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">Patient uploads</p>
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
          onSaved={() => refreshOverview()}
        />
      )}
    </main>
  )
}

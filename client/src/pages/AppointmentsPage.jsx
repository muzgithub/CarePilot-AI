import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  cancelAppointment,
  fetchAppointments,
  markAppointmentNoShow,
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

export default function AppointmentsPage() {
  const { user } = useAuth()
  const canBook = user?.role === 'patient' || user?.role === 'admin' || user?.role === 'navigator'
  const canMarkAttendance = user?.role === 'doctor' || user?.role === 'admin' || user?.role === 'navigator'
  const isPatient = user?.role === 'patient'

  const [data, setData] = useState(null)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [attendAppt, setAttendAppt] = useState(null)

  async function load(nextPage = page, nextStatus = status) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchAppointments({
        page: nextPage,
        perPage: 8,
        status: nextStatus || undefined,
      })
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load appointments')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(page, status)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status])

  async function runAction(id, action) {
    setBusyId(id)
    setError('')
    try {
      if (action === 'cancel') await cancelAppointment(id)
      if (action === 'no_show') await markAppointmentNoShow(id)
      await load(page, status)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  const items = data?.items || []
  const pagination = data?.pagination
  const revisitAlerts = isPatient
    ? items.filter((a) => a.status === 'completed' && a.suggested_revisit_on)
    : []

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Visits</h1>
          <p className="mt-1 text-sm text-slate-400">Book a visit or update attendance</p>
        </div>
        {canBook && (
          <Link
            to="/app/appointments/book"
            className="rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400"
          >
            Book a visit
          </Link>
        )}
      </div>

      {revisitAlerts.length > 0 && (
        <section className="space-y-2">
          {revisitAlerts.map((a) => (
            <div
              key={`revisit-${a.id}`}
              className="rounded-xl border border-rose-600/70 bg-rose-950/40 px-4 py-3 text-sm text-rose-100"
            >
              <p className="font-semibold text-rose-300">Revisit alert</p>
              <p>
                Doctor suggested you return on <strong>{a.suggested_revisit_on}</strong>
                {a.revisit_notes ? ` — ${a.revisit_notes}` : ''}.
              </p>
              <p className="mt-1 text-xs text-rose-200/70">
                After visit {a.appointment_number}. Check Messages for reminders.
              </p>
            </div>
          ))}
        </section>
      )}

      <select
        value={status}
        onChange={(e) => {
          setPage(1)
          setStatus(e.target.value)
        }}
        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
      >
        <option value="">All statuses</option>
        <option value="scheduled">Scheduled</option>
        <option value="completed">Completed</option>
        <option value="no_show">Not attended</option>
        <option value="cancelled">Cancelled</option>
      </select>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Visit</th>
              <th className="px-4 py-3 font-medium">When</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-slate-500">
                  Loading…
                </td>
              </tr>
            )}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={4} className="px-4 py-8 text-slate-500">
                  No appointments found.
                </td>
              </tr>
            )}
            {!loading &&
              items.map((a) => (
                <tr key={a.id} className="border-t border-slate-800/80">
                  <td className="px-4 py-3">
                    <p className="font-mono text-xs text-teal-300">{a.appointment_number}</p>
                    <p className="text-slate-100">{a.patient_name}</p>
                    <p className="text-xs text-slate-500">{a.doctor_name}</p>
                    {a.discussion_summary && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-400">{a.discussion_summary}</p>
                    )}
                    {a.suggested_revisit_on && (
                      <p className="mt-1 text-xs font-medium text-rose-400">
                        Revisit: {a.suggested_revisit_on}
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-400">{formatWhen(a.scheduled_at)}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-xs text-slate-300">
                      {a.status === 'no_show'
                        ? 'not attended'
                        : a.status === 'completed'
                          ? 'patient attended'
                          : a.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {a.status === 'scheduled' ? (
                      <div className="flex flex-wrap gap-2">
                        {canMarkAttendance && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === a.id}
                              onClick={() => setAttendAppt(a)}
                              className="text-teal-400 hover:underline disabled:opacity-50"
                            >
                              Patient attended
                            </button>
                            <button
                              type="button"
                              disabled={busyId === a.id}
                              onClick={() => runAction(a.id, 'no_show')}
                              className="text-amber-300 hover:underline disabled:opacity-50"
                            >
                              Not attended
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          disabled={busyId === a.id}
                          onClick={() => {
                            if (window.confirm(`Cancel ${a.appointment_number}?`)) {
                              runAction(a.id, 'cancel')
                            }
                          }}
                          className="text-red-400 hover:underline disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <span className="text-slate-600">—</span>
                    )}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>

      {pagination && (
        <div className="flex items-center justify-between text-sm text-slate-400">
          <p>
            Page {pagination.page} of {pagination.total_pages}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-lg border border-slate-700 px-3 py-1.5 disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {attendAppt && (
        <VisitAttendanceModal
          appointment={attendAppt}
          onClose={() => setAttendAppt(null)}
          onSaved={() => load(page, status)}
        />
      )}
    </main>
  )
}

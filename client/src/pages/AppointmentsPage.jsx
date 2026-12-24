import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  cancelAppointment,
  fetchAppointments,
  markAppointmentNoShow,
} from '../api/client'
import CareProgressBar from '../components/CareProgressBar'
import GlassLoader from '../components/GlassLoader'
import FeeStatusBadge from '../components/FeeStatusBadge'
import PageNextStep from '../components/PageNextStep'
import RescheduleModal from '../components/RescheduleModal'
import VisitAttendanceModal from '../components/VisitAttendanceModal'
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

function formatTime(value) {
  try {
    return new Intl.DateTimeFormat('en-IN', { timeStyle: 'short' }).format(new Date(value))
  } catch {
    return value
  }
}

function ymd(d) {
  const x = new Date(d)
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`
}

export default function AppointmentsPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const canBook = user?.role === 'patient' || user?.role === 'admin' || user?.role === 'navigator'
  const canMarkAttendance = user?.role === 'doctor' || user?.role === 'admin' || user?.role === 'navigator'
  const canReschedule =
    user?.role === 'patient' ||
    user?.role === 'doctor' ||
    user?.role === 'admin' ||
    user?.role === 'navigator'
  const isPatient = user?.role === 'patient'

  const [data, setData] = useState(null)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [view, setView] = useState('list') // list | calendar | queue
  const [calDate, setCalDate] = useState(ymd(new Date()))
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [attendAppt, setAttendAppt] = useState(null)
  const [rescheduleAppt, setRescheduleAppt] = useState(null)

  async function load(nextPage = page, nextStatus = status) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchAppointments({
        page: nextPage,
        perPage: view === 'list' ? 8 : 50,
        status: nextStatus || undefined,
        ...(view === 'calendar' || view === 'queue' ? { date: calDate } : {}),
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
  }, [page, status, view, calDate])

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

  const waitingQueue = useMemo(
    () =>
      items
        .filter((a) => a.status === 'scheduled')
        .slice()
        .sort((a, b) => new Date(a.scheduled_at) - new Date(b.scheduled_at)),
    [items],
  )

  const calendarByHour = useMemo(() => {
    const map = {}
    for (const a of items) {
      const hour = formatTime(a.scheduled_at)
      if (!map[hour]) map[hour] = []
      map[hour].push(a)
    }
    return Object.entries(map)
  }, [items])

  function actionButtons(a) {
    if (a.status !== 'scheduled') {
      if (a.status === 'completed' && canMarkAttendance) {
        return (
          <button
            type="button"
            className="text-teal-400 hover:underline"
            onClick={() =>
              navigate(`/app/prescriptions/new?patient_id=${a.patient_id}&from=visit`)
            }
          >
            Issue Rx
          </button>
        )
      }
      return <span className="text-slate-600">-</span>
    }
    return (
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
        {canReschedule && (
          <button
            type="button"
            disabled={busyId === a.id}
            onClick={() => setRescheduleAppt(a)}
            className="text-sky-300 hover:underline disabled:opacity-50"
          >
            {t('reschedule')}
          </button>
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
          {t('cancel')}
        </button>
      </div>
    )
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 space-y-6">
      {isPatient && <CareProgressBar />}

      <PageNextStep />

      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t('visits')}</h1>
          <p className="mt-1 text-sm text-slate-400">Book, reschedule, calendar & waiting queue</p>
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

      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'list', label: t('list') },
          { id: 'calendar', label: t('calendar') },
          { id: 'queue', label: t('waitingQueue') },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setView(tab.id)
              setPage(1)
            }}
            className={`rounded-lg px-3 py-1.5 text-sm ${
              view === tab.id
                ? 'bg-teal-500 text-slate-950'
                : 'border border-slate-700 text-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
        {(view === 'calendar' || view === 'queue') && (
          <input
            type="date"
            value={calDate}
            onChange={(e) => setCalDate(e.target.value)}
            className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-sm"
          />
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
                {a.revisit_notes ? ` - ${a.revisit_notes}` : ''}.
              </p>
              {canBook && (
                <Link
                  to="/app/appointments/book"
                  className="mt-3 inline-block rounded-lg bg-teal-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-teal-400"
                >
                  Book revisit →
                </Link>
              )}
            </div>
          ))}
        </section>
      )}

      {view === 'list' && (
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
      )}

      {error && <p className="text-sm text-red-400">{error}</p>}

      {view === 'queue' && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
          <h2 className="text-sm font-semibold text-teal-300">{t('waitingQueue')} · {calDate}</h2>
          {loading && <GlassLoader variant="list" label="Loading waiting queue…" />}
          {!loading && waitingQueue.length === 0 && (
            <p className="text-slate-500">No scheduled visits for this day.</p>
          )}
          <ol className="space-y-2">
            {waitingQueue.map((a, idx) => (
              <li
                key={a.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3 text-sm"
              >
                <div>
                  <span className="mr-2 font-mono text-teal-400">#{idx + 1}</span>
                  <span className="font-medium">{a.patient_name}</span>
                  <span className="text-slate-500"> · {a.doctor_name}</span>
                  <p className="text-xs text-slate-500">
                    {a.appointment_number} · {formatTime(a.scheduled_at)}
                  </p>
                </div>
                {actionButtons(a)}
              </li>
            ))}
          </ol>
        </section>
      )}

      {view === 'calendar' && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-teal-300">
            {t('calendar')} · {calDate}
          </h2>
          {loading && <GlassLoader variant="list" label="Loading calendar…" />}
          {!loading && calendarByHour.length === 0 && (
            <p className="text-slate-500">No visits on this date.</p>
          )}
          {calendarByHour.map(([hour, list]) => (
            <div key={hour} className="grid gap-2 border-t border-slate-800 pt-3 sm:grid-cols-[5rem_1fr]">
              <p className="font-mono text-xs text-slate-400 sm:pt-2">{hour}</p>
              <div className="space-y-2">
                {list.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 text-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-medium">{a.patient_name}</p>
                        <p className="text-xs text-slate-500">
                          {a.doctor_name} · {a.status} · {a.appointment_number}
                        </p>
                      </div>
                      {actionButtons(a)}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </section>
      )}

      {view === 'list' && (
        <>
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
                    <td colSpan={4} className="px-4 py-4">
                      <GlassLoader variant="list" label="Loading appointments…" />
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
                          <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                            {a.discussion_summary}
                          </p>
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
                        {a.status === 'completed' && Number(a.fee) > 0 && (
                          <div className="mt-1">
                            <FeeStatusBadge status={a.fee_payment_status} paid={a.fee_paid} />
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">{actionButtons(a)}</td>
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
        </>
      )}

      {attendAppt && (
        <VisitAttendanceModal
          appointment={attendAppt}
          onClose={() => setAttendAppt(null)}
          onSaved={(appt, opts) => {
            load(page, status)
            if (opts?.continueToRx && appt?.patient_id) {
              navigate(`/app/prescriptions/new?patient_id=${appt.patient_id}&from=visit`)
            }
          }}
        />
      )}

      {rescheduleAppt && (
        <RescheduleModal
          appointment={rescheduleAppt}
          onClose={() => setRescheduleAppt(null)}
          onSaved={() => load(page, status)}
        />
      )}
    </main>
  )
}

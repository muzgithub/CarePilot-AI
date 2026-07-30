import { useEffect, useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { fetchDashboard, markAllNotificationsRead } from '../api/client'

function formatValue(stat) {
  if (stat.format === 'currency') {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      maximumFractionDigits: 0,
    }).format(stat.value || 0)
  }
  return String(stat.value ?? 0)
}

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

const tooltipStyle = { background: 'var(--cp-chart-tooltip-bg)', border: '1px solid var(--cp-chart-tooltip-border)', color: 'var(--cp-text)' }
const labelStyle = { color: 'var(--cp-text)' }

export default function DashboardPage() {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [marking, setMarking] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const res = await fetchDashboard()
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load dashboard')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const unread = useMemo(
    () => (data?.notifications || []).filter((n) => !n.is_read).length,
    [data],
  )

  async function handleMarkRead() {
    setMarking(true)
    try {
      await markAllNotificationsRead()
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not update notifications')
    } finally {
      setMarking(false)
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-10" style={{ color: 'var(--cp-muted)' }}>
        Loading dashboard...
      </main>
    )
  }

  if (error && !data) {
    return (
      <main className="mx-auto max-w-6xl px-6 py-10">
        <p className="text-red-400">{error}</p>
        <button
          type="button"
          onClick={load}
          className="mt-4 rounded-lg border px-3 py-1.5 text-sm"
          style={{ borderColor: 'var(--cp-border)' }}
        >
          Retry
        </button>
      </main>
    )
  }

  return (
    <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold">Dashboard</h1>
        <p className="mt-2" style={{ color: 'var(--cp-muted)' }}>
          Patient stats, appointments, revenue, charts, and notifications
        </p>
      </div>

      {error && <p className="text-sm text-amber-300">{error}</p>}

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {(data?.stats || []).map((stat) => (
          <article
            key={stat.key}
            className="rounded-2xl border p-5"
            style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-bg-elevated)' }}
          >
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
              {stat.label}
            </p>
            <p className="mt-2 text-2xl font-semibold" style={{ color: 'var(--cp-accent)' }}>
              {formatValue(stat)}
            </p>
          </article>
        ))}
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <article
          className="rounded-2xl border p-5"
          style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-bg-elevated)' }}
        >
          <h2 className="text-sm font-medium" style={{ color: 'var(--cp-muted)' }}>
            Appointments (last 7 days)
          </h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.appointments_chart || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-chart-grid)" />
                <XAxis dataKey="label" stroke="var(--cp-chart-axis)" />
                <YAxis allowDecimals={false} stroke="var(--cp-chart-axis)" />
                <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} />
                <Bar dataKey="count" fill="#14b8a6" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>

        <article
          className="rounded-2xl border p-5"
          style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-bg-elevated)' }}
        >
          <h2 className="text-sm font-medium" style={{ color: 'var(--cp-muted)' }}>
            Revenue (last 6 months)
          </h2>
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data?.revenue_chart || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-chart-grid)" />
                <XAxis dataKey="label" stroke="var(--cp-chart-axis)" />
                <YAxis stroke="var(--cp-chart-axis)" />
                <Tooltip
                  formatter={(value) =>
                    new Intl.NumberFormat('en-IN', {
                      style: 'currency',
                      currency: 'INR',
                      maximumFractionDigits: 0,
                    }).format(value)
                  }
                  contentStyle={tooltipStyle}
                  labelStyle={labelStyle}
                />
                <Bar dataKey="amount" fill="#38bdf8" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </article>
      </section>

      <section className="grid gap-6 lg:grid-cols-2">
        <article
          className="rounded-2xl border p-5"
          style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-bg-elevated)' }}
        >
          <h2 className="text-sm font-medium" style={{ color: 'var(--cp-muted)' }}>
            Upcoming appointments
          </h2>
          <div className="mt-4 space-y-3">
            {(data?.upcoming_appointments || []).length === 0 && (
              <p className="text-sm" style={{ color: 'var(--cp-faint)' }}>
                No upcoming appointments.
              </p>
            )}
            {(data?.upcoming_appointments || []).map((appt) => (
              <div
                key={appt.id}
                className="rounded-xl border px-4 py-3"
                style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-bg)' }}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="font-medium">{appt.appointment_number}</p>
                  <p className="text-xs" style={{ color: 'var(--cp-accent)' }}>
                    {appt.status}
                  </p>
                </div>
                <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
                  {formatWhen(appt.scheduled_at)}
                </p>
                <p className="mt-1 text-xs" style={{ color: 'var(--cp-faint)' }}>
                  {appt.patient_name} · {appt.doctor_name}
                </p>
              </div>
            ))}
          </div>
        </article>

        <article
          className="rounded-2xl border p-5"
          style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-bg-elevated)' }}
        >
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium" style={{ color: 'var(--cp-muted)' }}>
              Notifications {unread > 0 ? `(${unread} unread)` : ''}
            </h2>
            <button
              type="button"
              disabled={marking || unread === 0}
              onClick={handleMarkRead}
              className="rounded-lg border px-2.5 py-1 text-xs disabled:opacity-40"
              style={{ borderColor: 'var(--cp-border)' }}
            >
              {marking ? 'Updating...' : 'Mark all read'}
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {(data?.notifications || []).length === 0 && (
              <p className="text-sm" style={{ color: 'var(--cp-faint)' }}>
                No notifications.
              </p>
            )}
            {(data?.notifications || []).map((note) => (
              <div
                key={note.id}
                className="rounded-xl border px-4 py-3"
                style={{
                  borderColor: note.is_read ? 'var(--cp-border)' : 'rgba(20, 184, 166, 0.35)',
                  background: note.is_read ? 'var(--cp-bg)' : 'rgba(20, 184, 166, 0.06)',
                }}
              >
                <p className="text-sm font-medium">{note.title}</p>
                <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
                  {note.body}
                </p>
                <p className="mt-2 text-xs" style={{ color: 'var(--cp-faint)' }}>
                  {formatWhen(note.created_at)}
                </p>
              </div>
            ))}
          </div>
        </article>
      </section>
    </main>
  )
}

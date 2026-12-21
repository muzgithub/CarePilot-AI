import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import AppPageShell from '../components/AppPageShell'
import PageNextStep from '../components/PageNextStep'
import { fetchAnalytics } from '../api/client'

const PIE_COLORS = ['#0d9488', '#2563eb', '#f59e0b', '#7c3aed', '#ec4899', '#64748b']

const KPI_META = {
  patients: { icon: '👥', accent: '#0d9488', hint: 'Active profiles' },
  appointments: { icon: '📅', accent: '#2563eb', hint: 'Total visits' },
  revenue: { icon: '💰', accent: '#10b981', hint: 'Collected total' },
  prescriptions: { icon: '💊', accent: '#7c3aed', hint: 'Issued & draft' },
  pharmacy_orders: { icon: '⚗️', accent: '#f59e0b', hint: 'Dispensed & queued' },
  open_reminders: { icon: '⏰', accent: '#ec4899', hint: 'Scheduled alerts' },
}

const tooltipStyle = {
  background: 'var(--cp-chart-tooltip-bg)',
  border: '1px solid var(--cp-chart-tooltip-border)',
  borderRadius: '12px',
  color: 'var(--cp-text)',
  boxShadow: '0 10px 25px rgba(15, 23, 42, 0.16)',
  fontSize: '12px',
}
const labelStyle = { color: 'var(--cp-text)', fontWeight: 600 }

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

function formatKpi(stat) {
  if (stat.format === 'currency') return formatCurrency(stat.value)
  return new Intl.NumberFormat('en-IN').format(stat.value ?? 0)
}

function buildSuggestedActions(data) {
  if (!data) return []
  const kpis = data.kpis || []
  const val = (key) => Number(kpis.find((k) => k.key === key)?.value || 0)
  const actions = []

  if (val('open_reminders') > 0) {
    actions.push({
      title: 'Follow-up reminders',
      hint: `${val('open_reminders')} open — medicine & revisit alerts`,
      to: '/app/follow-ups',
      icon: '⏰',
    })
  }

  const rxIssued = (data.charts?.prescriptions_by_status || []).find(
    (row) => String(row.name || row.status).toLowerCase() === 'issued',
  )
  if (Number(rxIssued?.value || rxIssued?.count || 0) > 0) {
    actions.push({
      title: 'Pharmacy dispense',
      hint: 'Issued prescriptions waiting at pharmacy desk',
      to: '/app/pharmacy',
      icon: '💊',
    })
  }

  if (val('pharmacy_orders') > 0) {
    actions.push({
      title: 'Pharmacy orders',
      hint: 'Review order pipeline and stock impact',
      to: '/app/pharmacy',
      icon: '⚗️',
    })
  }

  if (val('appointments') > 0) {
    actions.push({
      title: 'Visit calendar',
      hint: 'Queue and attendance for scheduled visits',
      to: '/app/appointments',
      icon: '📅',
    })
  }

  actions.push({
    title: 'Symptom intakes',
    hint: 'Review new patient forms and AI routing',
    to: '/app/health-interviews',
    icon: '🩺',
  })

  return actions.slice(0, 4)
}

export default function AnalyticsPage() {
  const [days, setDays] = useState(14)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load(nextDays = days) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchAnalytics({ days: nextDays })
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load analytics')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(days)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days])

  const charts = data?.charts || {}
  const tables = data?.tables || {}
  const suggestedActions = useMemo(() => buildSuggestedActions(data), [data])
  const topMedMax = useMemo(
    () => Math.max(1, ...(tables.top_medicines || []).map((r) => Number(r.times_prescribed || 0))),
    [tables.top_medicines],
  )

  return (
    <AppPageShell
      title="Analytics & Insights"
      subtitle="Live clinic performance, visit volume, revenue trends, and pharmacy activity"
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-xl border p-1"
            style={{ borderColor: 'var(--cp-border)', background: 'var(--cp-surface-2)' }}
            role="group"
            aria-label="Date range"
          >
            {[7, 14, 30].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold transition"
                style={
                  days === d
                    ? { background: 'var(--cp-accent)', color: '#ffffff' }
                    : { color: 'var(--cp-muted)' }
                }
              >
                {d}D
              </button>
            ))}
          </div>
          <button type="button" className="cp-btn text-xs" onClick={() => load(days)} disabled={loading}>
            {loading ? 'Refreshing…' : '↻ Refresh'}
          </button>
        </div>
      }
    >
      {error && <p className="cp-alert cp-alert-error">{error}</p>}

      {loading && (
        <div className="space-y-6" aria-busy="true" aria-label="Loading analytics">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="cp-card h-28 animate-pulse p-5" style={{ background: 'var(--cp-surface-2)' }} />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="cp-card h-80 animate-pulse p-5" style={{ background: 'var(--cp-surface-2)' }} />
            ))}
          </div>
        </div>
      )}

      {!loading && data && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(data.kpis || []).map((stat) => {
              const meta = KPI_META[stat.key] || { icon: '📊', accent: '#0d9488', hint: '' }
              return (
                <article
                  key={stat.key}
                  className="cp-card relative overflow-hidden p-5"
                  style={{ borderTop: `3px solid ${meta.accent}` }}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p
                        className="text-xs font-semibold uppercase tracking-wider"
                        style={{ color: 'var(--cp-muted)' }}
                      >
                        {stat.label}
                      </p>
                      <p className="mt-2 text-3xl font-bold tracking-tight" style={{ color: 'var(--cp-text)' }}>
                        {formatKpi(stat)}
                      </p>
                      {meta.hint ? (
                        <p className="mt-1 text-xs" style={{ color: 'var(--cp-faint)' }}>
                          {meta.hint}
                        </p>
                      ) : null}
                    </div>
                    <span
                      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-lg"
                      style={{
                        background: `color-mix(in srgb, ${meta.accent} 14%, transparent)`,
                        color: meta.accent,
                      }}
                      aria-hidden="true"
                    >
                      {meta.icon}
                    </span>
                  </div>
                </article>
              )
            })}
          </section>

          {suggestedActions.length > 0 && (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--cp-accent)' }}>
                  ✨ Recommended Actions
                </h2>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {suggestedActions.map((action) => (
                  <Link
                    key={action.to + action.title}
                    to={action.to}
                    className="cp-card group block p-4 transition hover:-translate-y-0.5"
                  >
                    <p className="text-sm font-semibold" style={{ color: 'var(--cp-text)' }}>
                      <span className="mr-1.5">{action.icon}</span>
                      {action.title}
                    </p>
                    <p className="mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
                      {action.hint}
                    </p>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <PageNextStep showSecondary={false} />

          <section className="grid gap-6 lg:grid-cols-2">
            <ChartCard
              title="Appointments trend"
              subtitle={`Daily visits over the last ${data.range_days} days`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.appointments_by_day || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-chart-grid)" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--cp-chart-axis)" fontSize={11} tickLine={false} />
                  <YAxis allowDecimals={false} stroke="var(--cp-chart-axis)" fontSize={11} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} />
                  <Bar dataKey="count" name="Visits" fill="#0d9488" radius={[8, 8, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard
              title="Revenue trend"
              subtitle={`Collected payments over the last ${data.range_days} days`}
            >
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={charts.revenue_by_day || []}>
                  <defs>
                    <linearGradient id="cpRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#2563eb" stopOpacity={0.35} />
                      <stop offset="95%" stopColor="#2563eb" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-chart-grid)" vertical={false} />
                  <XAxis dataKey="label" stroke="var(--cp-chart-axis)" fontSize={11} tickLine={false} />
                  <YAxis stroke="var(--cp-chart-axis)" fontSize={11} tickLine={false} />
                  <Tooltip
                    formatter={(value) => formatCurrency(value)}
                    contentStyle={tooltipStyle}
                    labelStyle={labelStyle}
                  />
                  <Area
                    type="monotone"
                    dataKey="amount"
                    name="Revenue"
                    stroke="#2563eb"
                    strokeWidth={2.5}
                    fill="url(#cpRevenueGrad)"
                    dot={{ r: 3, fill: '#2563eb' }}
                    activeDot={{ r: 5 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </ChartCard>
          </section>

          <section className="grid gap-6 md:grid-cols-2">
            <ChartCard title="Appointments by status" subtitle="Distribution across visit lifecycle">
              <DonutBlock data={charts.appointments_by_status || []} />
            </ChartCard>

            <ChartCard title="Payments by method" subtitle="Breakdown of paid transactions">
              <DonutBlock data={charts.payments_by_method || []} valueFormatter={formatCurrency} />
            </ChartCard>

            <ChartCard title="Prescriptions by status" subtitle="Draft, issued, and cancelled">
              <DonutBlock data={charts.prescriptions_by_status || []} />
            </ChartCard>

            <ChartCard title="Pharmacy orders by status" subtitle="Fulfillment pipeline">
              <DonutBlock data={charts.pharmacy_orders_by_status || []} />
            </ChartCard>
          </section>

          <section className="grid gap-6 lg:grid-cols-3">
            <ChartCard title="Follow-ups by type" subtitle="Scheduled patient reminders">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.followups_by_type || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-chart-grid)" vertical={false} />
                  <XAxis dataKey="name" stroke="var(--cp-chart-axis)" fontSize={11} tickLine={false} />
                  <YAxis allowDecimals={false} stroke="var(--cp-chart-axis)" fontSize={11} tickLine={false} />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} />
                  <Bar dataKey="value" name="Count" fill="#7c3aed" radius={[8, 8, 0, 0]} maxBarSize={36} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <article className="cp-card flex flex-col p-5">
              <div>
                <h2 className="text-sm font-bold" style={{ color: 'var(--cp-text)' }}>
                  Top prescribed medicines
                </h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--cp-muted)' }}>
                  Most frequently prescribed items
                </p>
              </div>
              <div className="mt-4 flex-1 space-y-3">
                {(tables.top_medicines || []).map((row) => {
                  const pct = Math.round((Number(row.times_prescribed || 0) / topMedMax) * 100)
                  return (
                    <div key={row.name} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium" style={{ color: 'var(--cp-text)' }}>
                          {row.name}
                        </span>
                        <span className="font-bold" style={{ color: 'var(--cp-accent)' }}>
                          {row.times_prescribed}×
                        </span>
                      </div>
                      <div
                        className="h-2 w-full overflow-hidden rounded-full"
                        style={{ background: 'var(--cp-surface-2)' }}
                      >
                        <div
                          className="h-full rounded-full"
                          style={{
                            width: `${pct}%`,
                            background: 'linear-gradient(90deg, #0d9488, #2563eb)',
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
                {(tables.top_medicines || []).length === 0 && (
                  <p className="py-8 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
                    No prescription data yet.
                  </p>
                )}
              </div>
            </article>

            <article className="cp-card flex flex-col p-5">
              <div>
                <h2 className="text-sm font-bold" style={{ color: 'var(--cp-text)' }}>
                  Recent paid transactions
                </h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--cp-muted)' }}>
                  Latest settled bills
                </p>
              </div>
              <div className="mt-4 flex-1 space-y-2.5">
                {(tables.recent_payments || []).map((p, idx) => (
                  <div
                    key={`${p.payment_number || 'pay'}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-sm"
                    style={{
                      borderColor: 'var(--cp-border)',
                      background: 'var(--cp-surface-2)',
                    }}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-semibold" style={{ color: 'var(--cp-accent)' }}>
                        {p.payment_number || '-'}
                      </p>
                      <p className="truncate text-xs" style={{ color: 'var(--cp-muted)' }}>
                        {p.patient_name || p.patient_code || 'Patient'} · {(p.method || '').toUpperCase()}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold" style={{ color: 'var(--cp-text)' }}>
                      {formatCurrency(p.amount)}
                    </span>
                  </div>
                ))}
                {(tables.recent_payments || []).length === 0 && (
                  <p className="py-8 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
                    No payments yet.
                  </p>
                )}
              </div>
            </article>
          </section>

          <p className="text-xs" style={{ color: 'var(--cp-faint)' }}>
            {data.disclaimer}
          </p>
        </>
      )}
    </AppPageShell>
  )
}

function ChartCard({ title, subtitle, children }) {
  return (
    <article className="cp-card p-5">
      <div>
        <h2 className="text-sm font-bold" style={{ color: 'var(--cp-text)' }}>
          {title}
        </h2>
        {subtitle ? (
          <p className="mt-0.5 text-xs" style={{ color: 'var(--cp-muted)' }}>
            {subtitle}
          </p>
        ) : null}
      </div>
      <div className="mt-4 h-64">{children}</div>
    </article>
  )
}

function DonutBlock({ data, valueFormatter }) {
  const rows = data || []
  if (rows.length === 0) {
    return (
      <p className="flex h-full items-center justify-center text-sm" style={{ color: 'var(--cp-muted)' }}>
        No data yet
      </p>
    )
  }
  return (
    <ResponsiveContainer width="100%" height="100%">
      <PieChart>
        <Pie
          data={rows}
          dataKey="value"
          nameKey="name"
          innerRadius={52}
          outerRadius={84}
          paddingAngle={3}
        >
          {rows.map((_, index) => (
            <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip
          formatter={(value) => (valueFormatter ? valueFormatter(value) : value)}
          contentStyle={tooltipStyle}
          labelStyle={labelStyle}
        />
        <Legend wrapperStyle={{ fontSize: '12px' }} />
      </PieChart>
    </ResponsiveContainer>
  )
}

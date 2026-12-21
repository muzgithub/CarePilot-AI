import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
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

const PIE_COLORS = ['#14b8a6', '#38bdf8', '#f59e0b', '#a78bfa', '#f472b6', '#94a3b8']

const tooltipStyle = {
  background: 'var(--cp-chart-tooltip-bg)',
  border: '1px solid var(--cp-chart-tooltip-border)',
  color: 'var(--cp-text)',
}
const labelStyle = { color: 'var(--cp-text)' }

function formatCurrency(value) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(value || 0)
}

function formatKpi(stat) {
  if (stat.format === 'currency') return formatCurrency(stat.value)
  return String(stat.value ?? 0)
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
    (row) => String(row.label || row.status).toLowerCase() === 'issued',
  )
  if (Number(rxIssued?.count || rxIssued?.value || 0) > 0) {
    actions.push({
      title: 'Pharmacy dispense',
      hint: 'Issued Rx waiting at pharmacy desk',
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
    hint: 'Run Care Agent on new patient forms',
    to: '/app/health-interviews',
    icon: '🤖',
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

  return (
    <AppPageShell
      title="Analytics"
      subtitle="Charts and operational reports across CarePilot modules"
      actions={
        <label className="flex items-center gap-2 text-sm" style={{ color: 'var(--cp-muted)' }}>
          <span>Range</span>
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="field field-input text-sm"
          >
            <option value={7}>Last 7 days</option>
            <option value={14}>Last 14 days</option>
            <option value={30}>Last 30 days</option>
          </select>
        </label>
      }
    >
      {error && <p className="cp-alert cp-alert-error">{error}</p>}

      {loading && (
        <div className="space-y-6" aria-busy="true" aria-label="Loading analytics">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="cp-card h-24 animate-pulse p-5" style={{ background: 'var(--cp-surface-2)' }} />
            ))}
          </div>
          <div className="grid gap-6 lg:grid-cols-2">
            {[0, 1].map((i) => (
              <div key={i} className="cp-card h-72 animate-pulse p-5" style={{ background: 'var(--cp-surface-2)' }} />
            ))}
          </div>
        </div>
      )}

      <PageNextStep showSecondary={false} />

      {!loading && data && suggestedActions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold" style={{ color: 'var(--cp-accent)' }}>
            🤖 AI suggested actions
          </h2>
          <div className="cp-analytics-actions">
            {suggestedActions.map((action) => (
              <Link key={action.to + action.title} to={action.to} className="cp-analytics-action-card">
                <p className="text-sm font-semibold" style={{ color: 'var(--cp-text)' }}>
                  {action.icon} {action.title}
                </p>
                <p className="mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
                  {action.hint}
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!loading && data && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(data.kpis || []).map((stat) => (
              <article key={stat.key} className="cp-card p-5">
                <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>
                  {stat.label}
                </p>
                <p className="mt-2 text-2xl font-bold" style={{ color: 'var(--cp-accent)' }}>
                  {formatKpi(stat)}
                </p>
              </article>
            ))}
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <ChartCard title={`Appointments by day (last ${data.range_days} days)`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.appointments_by_day || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-chart-grid)" />
                  <XAxis dataKey="label" stroke="var(--cp-chart-axis)" />
                  <YAxis allowDecimals={false} stroke="var(--cp-chart-axis)" />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} />
                  <Bar dataKey="count" fill="#14b8a6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title={`Revenue by day (last ${data.range_days} days)`}>
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.revenue_by_day || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-chart-grid)" />
                  <XAxis dataKey="label" stroke="var(--cp-chart-axis)" />
                  <YAxis stroke="var(--cp-chart-axis)" />
                  <Tooltip
                    formatter={(value) => formatCurrency(value)}
                    contentStyle={tooltipStyle}
                    labelStyle={labelStyle}
                  />
                  <Line type="monotone" dataKey="amount" stroke="#38bdf8" strokeWidth={2.5} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Appointments by status">
              <PieBlock data={charts.appointments_by_status || []} />
            </ChartCard>

            <ChartCard title="Payments by method (paid)">
              <PieBlock data={charts.payments_by_method || []} valueFormatter={formatCurrency} />
            </ChartCard>

            <ChartCard title="Prescriptions by status">
              <PieBlock data={charts.prescriptions_by_status || []} />
            </ChartCard>

            <ChartCard title="Pharmacy orders by status">
              <PieBlock data={charts.pharmacy_orders_by_status || []} />
            </ChartCard>

            <ChartCard title="Follow-ups by type">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={charts.followups_by_type || []}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--cp-chart-grid)" />
                  <XAxis dataKey="name" stroke="var(--cp-chart-axis)" />
                  <YAxis allowDecimals={false} stroke="var(--cp-chart-axis)" />
                  <Tooltip contentStyle={tooltipStyle} labelStyle={labelStyle} />
                  <Bar dataKey="value" fill="#a78bfa" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </ChartCard>
          </section>

          <section className="grid gap-6 lg:grid-cols-2">
            <article className="cp-card p-5">
              <h2 className="text-sm font-semibold" style={{ color: 'var(--cp-text)' }}>
                Top prescribed medicines
              </h2>
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead style={{ color: 'var(--cp-muted)' }}>
                    <tr>
                      <th className="pb-2 pr-4">Medicine</th>
                      <th className="pb-2">Times</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(tables.top_medicines || []).map((row) => (
                      <tr key={row.name} style={{ borderTop: '1px solid var(--cp-border)' }}>
                        <td className="py-2.5 pr-4" style={{ color: 'var(--cp-text)' }}>
                          {row.name}
                        </td>
                        <td className="py-2.5 font-semibold" style={{ color: 'var(--cp-accent)' }}>
                          {row.times_prescribed}
                        </td>
                      </tr>
                    ))}
                    {(tables.top_medicines || []).length === 0 && (
                      <tr>
                        <td colSpan={2} className="py-4" style={{ color: 'var(--cp-muted)' }}>
                          No prescription data yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="cp-card p-5">
              <h2 className="text-sm font-semibold" style={{ color: 'var(--cp-text)' }}>
                Recent payments report
              </h2>
              <div className="mt-4 space-y-2.5">
                {(tables.recent_payments || []).map((p, idx) => (
                  <div
                    key={`${p.payment_number || 'pay'}-${idx}`}
                    className="rounded-xl border px-3.5 py-2.5 text-sm"
                    style={{
                      borderColor: 'var(--cp-border)',
                      background: 'var(--cp-surface-2)',
                    }}
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-mono text-xs font-semibold" style={{ color: 'var(--cp-accent)' }}>
                        {p.payment_number || '-'}
                      </span>
                      <span className="font-semibold" style={{ color: 'var(--cp-text)' }}>
                        {formatCurrency(p.amount)}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--cp-muted)' }}>
                      {(p.method || '').toUpperCase()} · {p.status}
                      {p.patient_code ? ` · ${p.patient_code}` : ''}
                    </p>
                  </div>
                ))}
                {(tables.recent_payments || []).length === 0 && (
                  <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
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

function ChartCard({ title, children }) {
  return (
    <article className="cp-card p-5">
      <h2 className="text-sm font-semibold" style={{ color: 'var(--cp-text)' }}>
        {title}
      </h2>
      <div className="mt-4 h-64">{children}</div>
    </article>
  )
}

function PieBlock({ data, valueFormatter }) {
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
        <Pie data={rows} dataKey="value" nameKey="name" outerRadius={90} label>
          {rows.map((_, index) => (
            <Cell key={index} fill={PIE_COLORS[index % PIE_COLORS.length]} />
          ))}
        </Pie>
        <Tooltip
          formatter={(value) => (valueFormatter ? valueFormatter(value) : value)}
          contentStyle={tooltipStyle}
          labelStyle={labelStyle}
        />
        <Legend />
      </PieChart>
    </ResponsiveContainer>
  )
}

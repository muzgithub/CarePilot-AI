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
    <main className="mx-auto max-w-6xl px-6 py-8 space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Analytics</h1>
          <p className="mt-2 text-slate-400">Charts and operational reports across CarePilot modules</p>
        </div>
        <label className="text-sm text-slate-300">
          Range{' '}
          <select
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="ml-2 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
          >
            <option value={7}>7 days</option>
            <option value={14}>14 days</option>
            <option value={30}>30 days</option>
          </select>
        </label>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {loading && <p className="text-slate-400">Loading analytics...</p>}

      <PageNextStep showSecondary={false} />

      {!loading && data && suggestedActions.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-teal-300">🤖 AI suggested actions</h2>
          <div className="cp-analytics-actions">
            {suggestedActions.map((action) => (
              <Link key={action.to + action.title} to={action.to} className="cp-analytics-action-card">
                <p className="text-sm font-medium text-slate-100">
                  {action.icon} {action.title}
                </p>
                <p className="mt-1 text-xs text-slate-400">{action.hint}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {!loading && data && (
        <>
          <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(data.kpis || []).map((stat) => (
              <article
                key={stat.key}
                className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
              >
                <p className="text-sm text-slate-400">{stat.label}</p>
                <p className="mt-2 text-2xl font-semibold text-teal-300">{formatKpi(stat)}</p>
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
                  <Line
                    type="monotone"
                    dataKey="amount"
                    stroke="#38bdf8"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </ChartCard>

            <ChartCard title="Appointments by status">
              <PieBlock data={charts.appointments_by_status || []} />
            </ChartCard>

            <ChartCard title="Payments by method (paid)">
              <PieBlock
                data={charts.payments_by_method || []}
                valueFormatter={formatCurrency}
              />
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
            <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h2 className="text-sm font-medium text-slate-300">Top prescribed medicines</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="text-slate-500">
                    <tr>
                      <th className="pb-2 pr-4">Medicine</th>
                      <th className="pb-2">Times</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(tables.top_medicines || []).map((row) => (
                      <tr key={row.name} className="border-t border-slate-800">
                        <td className="py-2 pr-4 text-slate-200">{row.name}</td>
                        <td className="py-2 text-teal-300">{row.times_prescribed}</td>
                      </tr>
                    ))}
                    {(tables.top_medicines || []).length === 0 && (
                      <tr>
                        <td colSpan={2} className="py-4 text-slate-500">
                          No prescription data yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </article>

            <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
              <h2 className="text-sm font-medium text-slate-300">Recent payments report</h2>
              <div className="mt-4 space-y-2">
                {(tables.recent_payments || []).map((p, idx) => (
                  <div
                    key={`${p.payment_number || 'pay'}-${idx}`}
                    className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-2 text-sm"
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-mono text-xs text-teal-300">
                        {p.payment_number || '-'}
                      </span>
                      <span>{formatCurrency(p.amount)}</span>
                    </div>
                    <p className="text-xs text-slate-500">
                      {(p.method || '').toUpperCase()} · {p.status}
                      {p.patient_code ? ` · ${p.patient_code}` : ''}
                    </p>
                  </div>
                ))}
                {(tables.recent_payments || []).length === 0 && (
                  <p className="text-sm text-slate-500">No payments yet.</p>
                )}
              </div>
            </article>
          </section>

          <p className="text-xs text-slate-500">{data.disclaimer}</p>
        </>
      )}
    </main>
  )
}

function ChartCard({ title, children }) {
  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <h2 className="text-sm font-medium text-slate-300">{title}</h2>
      <div className="mt-4 h-64">{children}</div>
    </article>
  )
}

function PieBlock({ data, valueFormatter }) {
  const rows = data || []
  if (rows.length === 0) {
    return <p className="flex h-full items-center justify-center text-sm text-slate-500">No data</p>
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

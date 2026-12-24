import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchAiSmokeTest, fetchHealth, fetchIntegrationStatus } from '../api/client'
import GlassLoader from '../components/GlassLoader'

const MODULE_LINKS = [
  { to: '/app/home', label: 'Home' },
  { to: '/app/patients', label: 'Patients' },
  { to: '/app/doctors', label: 'Doctors' },
  { to: '/app/appointments', label: 'Appointments' },
  { to: '/app/health-interviews', label: 'Interviews' },
  { to: '/app/doctor-dashboard', label: 'Doctor desk' },
  { to: '/app/reports', label: 'Reports' },
  { to: '/app/prescriptions', label: 'Prescriptions' },
  { to: '/app/pharmacy', label: 'Pharmacy' },
  { to: '/app/payments', label: 'Payments' },
  { to: '/app/follow-ups', label: 'Follow-up' },
  { to: '/app/analytics', label: 'Analytics' },
  { to: '/app/notifications', label: 'Alerts' },
  { to: '/app/journey', label: 'Journey' },
  { to: '/app/ai-lab', label: 'AI Lab' },
]

export default function IntegrationPage() {
  const [health, setHealth] = useState(null)
  const [status, setStatus] = useState(null)
  const [aiSmoke, setAiSmoke] = useState(null)
  const [aiLoading, setAiLoading] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [h, s] = await Promise.all([fetchHealth(), fetchIntegrationStatus()])
      setHealth(h)
      setStatus(s?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Integration check failed')
      setStatus(null)
    } finally {
      setLoading(false)
    }
  }

  async function runAiSmoke() {
    setAiLoading(true)
    try {
      const res = await fetchAiSmokeTest()
      setAiSmoke(res?.data ?? null)
    } catch (err) {
      setAiSmoke({ ok: false, message: err?.response?.data?.message || err.message })
    } finally {
      setAiLoading(false)
    }
  }

  useEffect(() => {
    load()
  }, [])

  const summary = status?.summary
  const ready = summary?.ready

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Final Integration</h1>
          <p className="mt-2 text-slate-400">
            All feature modules use live REST APIs - MongoDB + Express (no mock JSON data layer).
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-slate-300 hover:border-teal-500"
        >
          Re-run checks
        </button>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {loading && <GlassLoader variant="list" label="Running integration checks…" />}

      {!loading && status && (
        <>
          <section className="grid gap-4 sm:grid-cols-3">
            <Stat
              label="API health"
              value={(health?.data?.status || health?.status) === 'ok' ? 'ok' : 'down'}
              hint={`module ${health?.data?.module ?? health?.module ?? '-'}`}
            />
            <Stat
              label="Checks passed"
              value={`${summary?.checks_ok ?? 0}/${summary?.checks_total ?? 0}`}
              hint={ready ? 'All modules ready' : 'Some checks failed'}
            />
            <Stat
              label="Data layer"
              value={status.mock_json_data_layer ? 'mock JSON' : 'REST + MongoDB'}
              hint={`${status.integration} · ${status.stack || 'mern'}`}
            />
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-medium text-slate-300">AI / LLM smoke test</h2>
              <button
                type="button"
                onClick={runAiSmoke}
                disabled={aiLoading}
                className="rounded-lg border border-teal-500/40 px-3 py-2 text-sm text-teal-200 hover:bg-teal-500/10 disabled:opacity-60"
              >
                {aiLoading ? 'Testing…' : 'Test Gemini / Groq'}
              </button>
            </div>
            {aiSmoke ? (
              <div className="cp-teal-surface rounded-xl px-4 py-3 text-sm space-y-1">
                <p>
                  <strong>{aiSmoke.ok ? 'Passed' : 'Failed'}</strong> — {aiSmoke.message}
                </p>
                {aiSmoke.configured ? (
                  <p className="cp-teal-surface-muted">
                    Gemini: {aiSmoke.configured.gemini ? 'yes' : 'no'} · Groq:{' '}
                    {aiSmoke.configured.groq ? 'yes' : 'no'}
                  </p>
                ) : null}
                {aiSmoke.source ? (
                  <p className="cp-teal-surface-muted">
                    Provider: {aiSmoke.source}
                    {aiSmoke.model ? ` · ${aiSmoke.model}` : ''}
                  </p>
                ) : null}
                {aiSmoke.text_sample ? (
                  <p className="cp-teal-surface-subtle">Text: {aiSmoke.text_sample}</p>
                ) : null}
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Verifies GEMINI_API_KEY and/or GROQ_API_KEY in server/.env. Rules fallback always works
                without keys.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h2 className="text-sm font-medium text-slate-300">Module checklist</h2>
            <div className="space-y-2">
              {(status.checks || []).map((c) => (
                <div
                  key={c.key}
                  className={`flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-3 text-sm ${
                    c.ok
                      ? 'border-teal-500/20 bg-teal-500/5'
                      : 'border-red-500/30 bg-red-500/5'
                  }`}
                >
                  <div>
                    <p className="font-medium text-slate-100">{c.label}</p>
                    <p className="text-xs text-slate-500">{c.detail}</p>
                  </div>
                  <span className={c.ok ? 'text-teal-300' : 'text-red-300'}>
                    {c.ok ? 'OK' : 'FAIL'}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
            <h2 className="text-sm font-medium text-slate-300">Registered REST endpoints</h2>
            <ul className="space-y-1 text-sm font-mono text-slate-400">
              {(status.rest_endpoints || []).map((ep) => (
                <li key={`${ep.method}-${ep.path}`}>
                  <span className="text-teal-300">{ep.method}</span> {ep.path}
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h2 className="text-sm font-medium text-slate-300">Open modules</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {MODULE_LINKS.map((m) => (
                <Link
                  key={m.to}
                  to={m.to}
                  className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300 hover:border-teal-500"
                >
                  {m.label}
                </Link>
              ))}
            </div>
          </section>

          {(status.notes || []).length > 0 && (
            <ul className="list-disc space-y-1 pl-5 text-xs text-slate-500">
              {status.notes.map((n) => (
                <li key={n}>{n}</li>
              ))}
            </ul>
          )}

          <p className="text-xs text-slate-500">{status.disclaimer}</p>
        </>
      )}
    </main>
  )
}

function Stat({ label, value, hint }) {
  return (
    <article className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
      <p className="text-sm text-slate-400">{label}</p>
      <p className="mt-2 text-xl font-semibold text-teal-300">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </article>
  )
}

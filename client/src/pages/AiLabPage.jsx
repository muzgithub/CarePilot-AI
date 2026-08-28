import { useState } from 'react'
import { runRoutingEval } from '../api/client'
import { useAuth } from '../context/AuthContext'

export default function AiLabPage() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [includeGemini, setIncludeGemini] = useState(true)
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')

  async function runEval() {
    setLoading(true)
    setError('')
    try {
      const res = await runRoutingEval({ include_gemini: includeGemini, limit: 28 })
      setResult(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Evaluation failed')
    } finally {
      setLoading(false)
    }
  }

  const summary = result?.summary

  return (
    <main className="mx-auto max-w-6xl space-y-6 px-6 py-8">
      <div>
        <h1 className="text-2xl font-semibold">AI routing scoreboard</h1>
        <p className="mt-2 max-w-3xl text-slate-400">
          Labeled symptom → department cases. Compare rule engine vs Gemini against gold navigation
          labels. Not a diagnosis model - care routing accuracy only.
        </p>
        <p className="mt-1 text-xs text-slate-500">Signed in as {user?.role}</p>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4">
        <label className="flex items-center gap-2 text-sm text-slate-300">
          <input
            type="checkbox"
            checked={includeGemini}
            onChange={(e) => setIncludeGemini(e.target.checked)}
          />
          Include Gemini (slower; needs API key)
        </label>
        <button
          type="button"
          onClick={runEval}
          disabled={loading}
          className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
        >
          {loading ? 'Scoring cases...' : 'Run evaluation'}
        </button>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {summary && (
        <div className="grid gap-3 sm:grid-cols-3">
          <ScoreCard
            label="Rules accuracy"
            value={`${summary.rules_accuracy_pct}%`}
            sub={`${summary.rules_hits}/${summary.total_cases} cases`}
          />
          <ScoreCard
            label="Gemini accuracy"
            value={
              summary.gemini_accuracy_pct === null || summary.gemini_accuracy_pct === undefined
                ? 'n/a'
                : `${summary.gemini_accuracy_pct}%`
            }
            sub={
              summary.gemini_configured
                ? `${summary.gemini_hits}/${summary.gemini_cases_scored} scored`
                : 'GEMINI_API_KEY not configured'
            }
          />
          <ScoreCard
            label="Both match gold"
            value={summary.both_match_gold}
            sub={`${summary.total_cases} labeled cases`}
          />
        </div>
      )}

      {result?.methodology && (
        <p className="text-xs text-slate-500">{result.methodology}</p>
      )}

      {result?.cases?.length > 0 && (
        <div className="overflow-x-auto rounded-2xl border border-slate-800">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-900 text-xs uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-3 py-2">Case</th>
                <th className="px-3 py-2">Symptoms</th>
                <th className="px-3 py-2">Gold</th>
                <th className="px-3 py-2">Rules</th>
                <th className="px-3 py-2">Gemini</th>
              </tr>
            </thead>
            <tbody>
              {result.cases.map((c) => (
                <tr key={c.id} className="border-t border-slate-800 align-top">
                  <td className="px-3 py-2 font-mono text-xs text-teal-300">{c.id}</td>
                  <td className="px-3 py-2 text-slate-300">
                    <p>{c.symptoms}</p>
                    <p className="mt-1 text-xs text-slate-500">{c.duration}</p>
                  </td>
                  <td className="px-3 py-2 text-slate-200">{c.gold_department}</td>
                  <td className="px-3 py-2">
                    <DeptCell dept={c.rules?.department} ok={c.rules?.match_gold} />
                  </td>
                  <td className="px-3 py-2">
                    {c.gemini ? (
                      <DeptCell dept={c.gemini.department} ok={c.gemini.match_gold} />
                    ) : (
                      <span className="text-slate-600">-</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="text-xs text-amber-200/80">
        {result?.disclaimer ||
          'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'}
      </p>
    </main>
  )
}

function ScoreCard({ label, value, sub }) {
  return (
    <div className="rounded-xl border border-slate-700 bg-slate-900/60 px-4 py-3">
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-100">{value}</p>
      <p className="text-xs text-slate-400">{sub}</p>
    </div>
  )
}

function DeptCell({ dept, ok }) {
  return (
    <span className={ok ? 'text-teal-300' : 'text-rose-300'}>
      {dept} {ok ? '✓' : '✗'}
    </span>
  )
}

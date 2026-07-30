import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchHealthInterviews } from '../api/client'
import { useAuth } from '../context/AuthContext'

const DISCLAIMER =
  'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'

function formatWhen(value) {
  if (!value) return '—'
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return String(value)
  }
}

export default function HealthInterviewsPage() {
  const { user } = useAuth()
  const canCreate = ['patient', 'admin', 'navigator', 'doctor'].includes(user?.role)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchHealthInterviews({ page, perPage: 8 })
      .then((res) => {
        if (active) setData(res?.data ?? null)
      })
      .catch((err) => {
        if (active) {
          setError(err?.response?.data?.message || err.message || 'Failed to load interviews')
          setData(null)
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [page])

  const items = data?.items || []
  const pagination = data?.pagination
  const title = user?.role === 'patient' ? 'My symptoms' : 'Symptom forms'
  const subtitle =
    user?.role === 'patient'
      ? 'Describe how you feel — we guide you to the right care'
      : 'Review patient intake forms. Open View detail for the full submission.'

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
        </div>
        {canCreate && (
          <Link
            to="/app/health-interviews/new"
            className="rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400"
          >
            New symptom form
          </Link>
        )}
      </div>

      <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
        {data?.disclaimer || DISCLAIMER}
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {/* Desktop / tablet table */}
      <section className="hidden overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70 sm:block">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Patient</th>
              <th className="px-4 py-3 font-medium">Symptoms</th>
              <th className="px-4 py-3 font-medium">Duration</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Created</th>
              <th className="px-4 py-3 font-medium text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-slate-500">
                  Loading interviews...
                </td>
              </tr>
            )}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-slate-500">
                  No symptom forms yet.
                  {canCreate ? ' Start one to collect intake details.' : ''}
                </td>
              </tr>
            )}
            {!loading &&
              items.map((item) => (
                <tr key={item.id} className="border-t border-slate-800/80">
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-100">{item.patient_name || '—'}</p>
                    <p className="font-mono text-xs text-teal-300">{item.patient_code}</p>
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    <p className="line-clamp-2 text-slate-300">{item.symptoms}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-400">{item.symptom_duration}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-teal-500/15 px-2 py-0.5 text-xs capitalize text-teal-300">
                      {item.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatWhen(item.created_at)}</td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to={`/app/health-interviews/${item.id}`}
                      className="inline-flex rounded-lg border border-teal-500/40 bg-teal-500/10 px-3 py-1.5 text-xs font-medium text-teal-200 hover:bg-teal-500/20"
                    >
                      View detail
                    </Link>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>

      {/* Mobile cards */}
      <section className="space-y-3 sm:hidden">
        {loading && <p className="text-sm text-slate-500">Loading interviews...</p>}
        {!loading && items.length === 0 && (
          <p className="rounded-2xl border border-slate-800 bg-slate-900/70 px-4 py-6 text-sm text-slate-500">
            No symptom forms yet.
          </p>
        )}
        {!loading &&
          items.map((item) => (
            <article
              key={item.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-slate-100">{item.patient_name || '—'}</p>
                  <p className="font-mono text-xs text-teal-300">{item.patient_code}</p>
                </div>
                <span className="rounded bg-teal-500/15 px-2 py-0.5 text-xs capitalize text-teal-300">
                  {item.status}
                </span>
              </div>
              <p className="text-sm text-slate-300 line-clamp-3">{item.symptoms}</p>
              <p className="text-xs text-slate-500">
                Duration: {item.symptom_duration} · {formatWhen(item.created_at)}
              </p>
              <Link
                to={`/app/health-interviews/${item.id}`}
                className="inline-flex w-full items-center justify-center rounded-lg bg-teal-500 px-3 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400"
              >
                View detail
              </Link>
            </article>
          ))}
      </section>

      {pagination && (
        <div className="flex items-center justify-between text-sm text-slate-400">
          <p>
            Page {pagination.page} of {pagination.total_pages} · {pagination.total} total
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
    </main>
  )
}

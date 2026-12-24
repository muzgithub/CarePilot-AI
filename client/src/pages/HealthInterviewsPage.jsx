import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { fetchHealthInterviews } from '../api/client'
import GlassLoader from '../components/GlassLoader'
import { useAuth } from '../context/AuthContext'

const DISCLAIMER =
  'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'

function formatWhen(value) {
  if (!value) return '-'
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return String(value)
  }
}

function BookingAction({ item, canBook, className, fullWidth = false }) {
  const booked = Boolean(item.doctor_booked || item.booking)
  const doctorName = item.booking?.doctor_name || item.assignment?.doctor_name
  if (booked) {
    return (
      <span
        className={`cp-teal-surface inline-flex items-center justify-center rounded-lg px-3 py-1.5 text-xs font-semibold ${
          fullWidth ? 'w-full py-2.5 text-sm' : ''
        } ${className || ''}`}
        title={
          item.booking?.appointment_number
            ? `${item.booking.appointment_number}${
                item.booking.scheduled_at ? ` · ${item.booking.scheduled_at}` : ''
              }`
            : undefined
        }
      >
        Doctor booked{doctorName ? ` · ${doctorName}` : ''}
      </span>
    )
  }
  if (!canBook) {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-lg border border-slate-700 px-3 py-1.5 text-xs font-medium text-slate-400 ${
          fullWidth ? 'w-full py-2.5 text-sm' : ''
        } ${className || ''}`}
      >
        Not booked yet
      </span>
    )
  }
  return (
    <Link
      to={`/app/health-interviews/${item.id}/suggest-book`}
      className={`inline-flex items-center justify-center rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-teal-400 ${
        fullWidth ? 'w-full py-2.5 text-sm' : ''
      } ${className || ''}`}
    >
      {fullWidth ? 'Suggested doctors & book' : 'Suggest & book'}
    </Link>
  )
}

export default function HealthInterviewsPage() {
  const { user } = useAuth()
  const [searchParams] = useSearchParams()
  const patientFilter = searchParams.get('patient_id') || ''
  const canCreate = ['patient', 'admin', 'navigator', 'doctor'].includes(user?.role)
  const canBook = canCreate
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)

  useEffect(() => {
    setPage(1)
  }, [patientFilter])

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchHealthInterviews({
      page,
      perPage: 8,
      ...(patientFilter ? { patientId: patientFilter } : {}),
    })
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
  }, [page, patientFilter])

  const items = data?.items || []
  const pagination = data?.pagination
  const title = user?.role === 'patient' ? 'My symptoms' : 'Symptom forms'
  const subtitle =
    user?.role === 'patient'
      ? 'Describe how you feel - we guide you to the right care'
      : user?.role === 'doctor'
        ? patientFilter
          ? 'Symptom forms for the selected patient (assigned / your visits only).'
          : 'Review symptom forms for your assigned patients and visits.'
        : 'Review patient intake forms. Open View detail for the full submission.'

  return (
    <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{title}</h1>
          <p className="mt-1 text-sm text-slate-400">{subtitle}</p>
          {patientFilter && (
            <Link
              to="/app/health-interviews"
              className="mt-2 inline-block text-sm text-teal-400 hover:underline"
            >
              Clear patient filter
            </Link>
          )}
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
                <td colSpan={6} className="px-4 py-4">
                  <GlassLoader variant="list" label="Loading symptom forms…" />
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
                    <p className="font-medium text-slate-100">{item.patient_name || '-'}</p>
                    <p className="font-mono text-xs text-teal-300">{item.patient_code}</p>
                  </td>
                  <td className="px-4 py-3 max-w-xs">
                    <p className="line-clamp-2 text-slate-300">{item.symptoms}</p>
                  </td>
                  <td className="px-4 py-3 text-slate-400">{item.symptom_duration}</td>
                  <td className="px-4 py-3">
                    <span className="cp-teal-chip capitalize">
                      {item.status}
                    </span>
                    {item.doctor_booked || item.booking ? (
                      <p className="mt-1 text-[11px] font-medium text-teal-300">
                        Doctor booked
                        {item.booking?.doctor_name ? ` · ${item.booking.doctor_name}` : ''}
                      </p>
                    ) : item.assignment?.doctor_name ? (
                      <p className="mt-1 text-[11px] font-medium text-slate-400">
                        Doctor assigned · {item.assignment.doctor_name}
                      </p>
                    ) : null}
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{formatWhen(item.created_at)}</td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      <BookingAction item={item} canBook={canBook} />
                      <Link
                        to={`/app/health-interviews/${item.id}`}
                        className="inline-flex rounded-lg border border-slate-600 px-3 py-1.5 text-xs font-medium text-slate-300 hover:border-teal-500/40 hover:text-teal-200"
                      >
                        View detail
                      </Link>
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </section>

      {/* Mobile cards */}
      <section className="space-y-3 sm:hidden">
        {loading && <GlassLoader variant="list" label="Loading symptom forms…" />}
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
                  <p className="font-medium text-slate-100">{item.patient_name || '-'}</p>
                  <p className="font-mono text-xs text-teal-300">{item.patient_code}</p>
                </div>
                <div className="text-right">
                  <span className="cp-teal-chip capitalize">
                    {item.status}
                  </span>
                  {(item.doctor_booked || item.booking) && (
                    <p className="mt-1 text-[11px] font-medium text-teal-300">Doctor booked</p>
                  )}
                  {!item.doctor_booked && !item.booking && item.assignment?.doctor_name && (
                    <p className="mt-1 text-[11px] font-medium text-slate-400">Doctor assigned</p>
                  )}
                </div>
              </div>
              <p className="text-sm text-slate-300 line-clamp-3">{item.symptoms}</p>
              <p className="text-xs text-slate-500">
                Duration: {item.symptom_duration} · {formatWhen(item.created_at)}
              </p>
              <div className="flex flex-col gap-2">
                <BookingAction item={item} canBook={canBook} fullWidth />
                <Link
                  to={`/app/health-interviews/${item.id}`}
                  className="inline-flex w-full items-center justify-center rounded-lg border border-slate-600 px-3 py-2 text-sm font-medium text-slate-300 hover:border-teal-500/40"
                >
                  View detail
                </Link>
              </div>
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

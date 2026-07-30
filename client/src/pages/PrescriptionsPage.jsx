import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { cancelPrescription, fetchPrescriptions, issuePrescription } from '../api/client'
import { useAuth } from '../context/AuthContext'

const CAN_WRITE = ['admin', 'navigator', 'doctor']

export default function PrescriptionsPage() {
  const { user } = useAuth()
  const canWrite = CAN_WRITE.includes(user?.role)
  const isPatient = user?.role === 'patient'
  const [data, setData] = useState(null)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)

  async function load(nextPage = page, nextStatus = status) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchPrescriptions({
        page: nextPage,
        perPage: 8,
        status: nextStatus || undefined,
      })
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load prescriptions')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(page, status)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status])

  async function handleIssue(id) {
    setBusyId(id)
    try {
      await issuePrescription(id)
      await load(page, status)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Issue failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCancel(id, number) {
    if (!window.confirm(`Cancel prescription ${number}?`)) return
    setBusyId(id)
    try {
      await cancelPrescription(id)
      await load(page, status)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Cancel failed')
    } finally {
      setBusyId(null)
    }
  }

  const items = data?.items || []
  const pagination = data?.pagination

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Medicines</h1>
          <p className="mt-1 text-sm text-slate-400">
            {isPatient ? 'Your prescriptions — order from here' : 'Write and issue prescriptions'}
          </p>
        </div>
        {canWrite && (
          <Link
            to="/app/prescriptions/new"
            className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400"
          >
            New prescription
          </Link>
        )}
      </div>

      <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
        {data?.disclaimer ||
          'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'}
      </div>

      <select
        value={status}
        onChange={(e) => {
          setPage(1)
          setStatus(e.target.value)
        }}
        className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm"
      >
        <option value="">All statuses</option>
        <option value="draft">Draft</option>
        <option value="issued">Issued</option>
        <option value="cancelled">Cancelled</option>
      </select>

      {error && <p className="text-sm text-red-400">{error}</p>}

      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-slate-800 text-slate-400">
            <tr>
              <th className="px-4 py-3 font-medium">Number</th>
              <th className="px-4 py-3 font-medium">Patient</th>
              <th className="px-4 py-3 font-medium">Doctor</th>
              <th className="px-4 py-3 font-medium">Items</th>
              <th className="px-4 py-3 font-medium">Status</th>
              <th className="px-4 py-3 font-medium">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-slate-500">
                  Loading...
                </td>
              </tr>
            )}
            {!loading && items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-slate-500">
                  No prescriptions found.
                </td>
              </tr>
            )}
            {!loading &&
              items.map((rx) => (
                <tr key={rx.id} className="border-t border-slate-800/80">
                  <td className="px-4 py-3 font-mono text-xs text-teal-300">
                    {rx.prescription_number}
                  </td>
                  <td className="px-4 py-3">
                    <p>{rx.patient_name}</p>
                    <p className="text-xs text-slate-500">{rx.patient_code}</p>
                  </td>
                  <td className="px-4 py-3">
                    <p>{rx.doctor_name}</p>
                    <p className="text-xs text-slate-500">{rx.doctor_code}</p>
                  </td>
                  <td className="px-4 py-3">{rx.item_count}</td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-xs">{rx.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-2">
                      <Link
                        to={`/app/prescriptions/${rx.id}`}
                        className="text-teal-400 hover:underline"
                      >
                        Open
                      </Link>
                      {isPatient && rx.status === 'issued' && (
                        <Link
                          to={`/app/pharmacy?prescription_id=${rx.id}`}
                          className="text-teal-300 hover:underline"
                        >
                          Order
                        </Link>
                      )}
                      {canWrite && rx.status === 'draft' && (
                        <button
                          type="button"
                          disabled={busyId === rx.id}
                          onClick={() => handleIssue(rx.id)}
                          className="text-teal-300 hover:underline disabled:opacity-50"
                        >
                          Issue
                        </button>
                      )}
                      {canWrite && rx.status !== 'cancelled' && (
                        <button
                          type="button"
                          disabled={busyId === rx.id}
                          onClick={() => handleCancel(rx.id, rx.prescription_number)}
                          className="text-red-400 hover:underline disabled:opacity-50"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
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

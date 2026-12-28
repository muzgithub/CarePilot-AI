import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { deletePatient, fetchPatients } from '../api/client'
import { Avatar } from '../components/Icon'
import GlassLoader from '../components/GlassLoader'
import { useAuth } from '../context/AuthContext'

const STAFF = ['admin', 'navigator', 'doctor']

export default function PatientsPage() {
  const { user } = useAuth()
  const isStaff = STAFF.includes(user?.role)
  const [search, setSearch] = useState('')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(1)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [deletingId, setDeletingId] = useState(null)

  async function load(nextPage = page, nextQuery = query) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchPatients({ search: nextQuery, page: nextPage, perPage: 5 })
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load patients')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(page, query)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, query])

  function handleSearch(e) {
    e.preventDefault()
    setPage(1)
    setQuery(search.trim())
  }

  async function handleDelete(id, name) {
    if (!window.confirm(`Delete patient "${name}"?`)) return
    setDeletingId(id)
    try {
      await deletePatient(id)
      await load(page, query)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Delete failed')
    } finally {
      setDeletingId(null)
    }
  }

  const items = data?.items || []
  const pagination = data?.pagination

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Patients</h1>
          <p className="mt-2 text-slate-400">CRUD, search, pagination, and validation</p>
        </div>
        {isStaff && (
          <Link
            to="/app/patients/new"
            className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400"
          >
            Add patient
          </Link>
        )}
      </div>

      <form onSubmit={handleSearch} className="flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, email, phone, code..."
          className="min-w-[240px] flex-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-sm outline-none focus:border-teal-500"
        />
        <button
          type="submit"
          className="rounded-lg border border-slate-700 px-4 py-2 text-sm hover:border-teal-500"
        >
          Search
        </button>
      </form>

      {error && <p className="text-sm text-red-400">{error}</p>}

      {loading ? (
        <GlassLoader variant="list" label="Loading patients…" />
      ) : (
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Email</th>
                <th className="px-4 py-3 font-medium">Phone</th>
                <th className="px-4 py-3 font-medium">Blood</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-slate-500">
                    No patients found.
                  </td>
                </tr>
              )}
              {items.map((p) => (
                  <tr key={p.id} className="border-t border-slate-800/80">
                    <td className="px-4 py-3 font-mono text-xs text-teal-300">{p.patient_code}</td>
                    <td className="px-4 py-3">
                      <span className="cp-person font-medium">
                        <Avatar name={p.full_name} size={30} />
                        {p.full_name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-400">{p.email}</td>
                    <td className="px-4 py-3 text-slate-400">{p.phone || '-'}</td>
                    <td className="px-4 py-3">{p.blood_group}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-xs ${
                          p.is_active
                            ? 'cp-teal-chip'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {p.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link
                          to={`/app/patients/${p.id}`}
                          className="text-teal-400 hover:underline"
                        >
                          {user?.role === 'doctor' ? 'Details' : 'Edit'}
                        </Link>
                        {['admin', 'navigator', 'doctor'].includes(user?.role) && (
                          <Link
                            to={`/app/health-interviews?patient_id=${p.id}`}
                            className="text-teal-400 hover:underline"
                          >
                            Symptoms
                          </Link>
                        )}
                        {user?.role === 'doctor' && (
                          <Link
                            to={`/app/doctor-dashboard`}
                            onClick={() => {
                              try {
                                sessionStorage.setItem('cp_doctor_selected_patient', p.id)
                              } catch {
                                /* ignore */
                              }
                            }}
                            className="text-teal-400 hover:underline"
                          >
                            Desk
                          </Link>
                        )}
                        {isStaff && user?.role !== 'doctor' && (
                          <button
                            type="button"
                            disabled={deletingId === p.id}
                            onClick={() => handleDelete(p.id, p.full_name)}
                            className="text-red-400 hover:underline disabled:opacity-50"
                          >
                            {deletingId === p.id ? '...' : 'Delete'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </section>
      )}

      {!loading && pagination && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-400">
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

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import DoctorPhoto from '../components/DoctorPhoto'
import { Avatar } from '../components/Icon'
import { deleteDoctor, fetchDoctors } from '../api/client'
import GlassLoader from '../components/GlassLoader'
import { useAuth } from '../context/AuthContext'

const STAFF = ['admin', 'navigator']

export default function DoctorsPage() {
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
      const res = await fetchDoctors({ search: nextQuery, page: nextPage, perPage: 5 })
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load doctors')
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
    if (!window.confirm(`Delete doctor "${name}"?`)) return
    setDeletingId(id)
    try {
      await deleteDoctor(id)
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
          <h1 className="text-2xl font-semibold">Doctors</h1>
          <p className="mt-2 text-slate-400">CRUD, availability, and working hours</p>
        </div>
        {isStaff && (
          <Link
            to="/app/doctors/new"
            className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400"
          >
            Add doctor
          </Link>
        )}
      </div>

      <form onSubmit={handleSearch} className="flex flex-wrap gap-3">
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search name, department, specialization..."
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
        <GlassLoader variant="list" label="Loading doctors…" />
      ) : (
      <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-800 text-slate-400">
              <tr>
                <th className="px-4 py-3 font-medium">Code</th>
                <th className="px-4 py-3 font-medium">Name</th>
                <th className="px-4 py-3 font-medium">Department</th>
                <th className="px-4 py-3 font-medium">Specialization</th>
                <th className="px-4 py-3 font-medium">Fee</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-slate-500">
                    No doctors found.
                  </td>
                </tr>
              )}
              {items.map((d) => (
                  <tr key={d.id} className="border-t border-slate-800/80">
                    <td className="px-4 py-3 font-mono text-xs text-teal-300">{d.doctor_code}</td>
                    <td className="px-4 py-3">
                      <span className="cp-person font-medium">
                        {d.photo_url ? (
                          <DoctorPhoto src={d.photo_url} name={d.full_name} className="cp-doctor-photo-xs" />
                        ) : (
                          <Avatar name={d.full_name} size={30} />
                        )}
                        {d.full_name}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-400">{d.department}</td>
                    <td className="px-4 py-3 text-slate-400">{d.specialization}</td>
                    <td className="px-4 py-3">
                      {new Intl.NumberFormat('en-IN', {
                        style: 'currency',
                        currency: 'INR',
                        maximumFractionDigits: 0,
                      }).format(d.consultation_fee || 0)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded px-2 py-0.5 text-xs ${
                          d.is_active
                            ? 'cp-teal-chip'
                            : 'bg-slate-700 text-slate-300'
                        }`}
                      >
                        {d.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <Link to={`/app/doctors/${d.id}`} className="text-teal-400 hover:underline">
                          Manage
                        </Link>
                        {isStaff && (
                          <button
                            type="button"
                            disabled={deletingId === d.id}
                            onClick={() => handleDelete(d.id, d.full_name)}
                            className="text-red-400 hover:underline disabled:opacity-50"
                          >
                            {deletingId === d.id ? '...' : 'Delete'}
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

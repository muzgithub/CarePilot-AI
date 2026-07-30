import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  fetchPatients,
  fetchReport,
  fetchReports,
  resummarizeReport,
  uploadReport,
} from '../api/client'
import { useAuth } from '../context/AuthContext'

export default function ReportsPage() {
  const { user } = useAuth()
  const [patients, setPatients] = useState([])
  const [patientId, setPatientId] = useState('')
  const [title, setTitle] = useState('')
  const [file, setFile] = useState(null)
  const [list, setList] = useState(null)
  const [selected, setSelected] = useState(null)
  const [page, setPage] = useState(1)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [summarizing, setSummarizing] = useState(false)

  async function loadList(nextPage = page, nextPatientId = patientId) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchReports({
        page: nextPage,
        perPage: 8,
        patientId: nextPatientId || undefined,
      })
      setList(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load reports')
      setList(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    let active = true
    fetchPatients({ page: 1, perPage: 50 })
      .then((res) => {
        if (!active) return
        const items = res?.data?.items || []
        setPatients(items)
        if (user?.role === 'patient' && items.length === 1) {
          setPatientId(String(items[0].id))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [user?.role])

  useEffect(() => {
    loadList(page, patientId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, patientId])

  async function handleUpload(e) {
    e.preventDefault()
    if (!patientId || !file) {
      setError('Select a patient and choose a file')
      return
    }
    setUploading(true)
    setError('')
    setMessage('')
    try {
      const res = await uploadReport({
        patientId: String(patientId),
        title,
        file,
      })
      setMessage(`Uploaded report #${res?.data?.report?.id}`)
      setFile(null)
      setTitle('')
      setSelected(res?.data?.report ?? null)
      await loadList(1, patientId)
      setPage(1)
    } catch (err) {
      const apiErrors = err?.response?.data?.errors
      setError(
        apiErrors?.file ||
          apiErrors?.patient_id ||
          err?.response?.data?.message ||
          err.message ||
          'Upload failed',
      )
    } finally {
      setUploading(false)
    }
  }

  async function openReport(id) {
    setError('')
    try {
      const res = await fetchReport(id)
      setSelected(res?.data?.report ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to open report')
    }
  }

  async function handleResummarize() {
    if (!selected?.id) return
    setSummarizing(true)
    setError('')
    try {
      const res = await resummarizeReport(selected.id)
      setSelected(res?.data?.report ?? null)
      setMessage('Summary refreshed')
      await loadList(page, patientId)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Summarize failed')
    } finally {
      setSummarizing(false)
    }
  }

  const items = list?.items || []
  const pagination = list?.pagination

  return (
    <main className="mx-auto max-w-6xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reports</h1>
        <p className="mt-2 text-slate-400">Upload, extract text, and Gemini summary</p>
      </div>

      <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
        {list?.disclaimer ||
          'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'}
      </div>

      <form
        onSubmit={handleUpload}
        className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
      >
        <h2 className="text-sm font-medium text-slate-300">Upload report</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="block text-sm">
            <span className="text-slate-300">Patient</span>
            <select
              required
              value={patientId}
              onChange={(e) => {
                setPage(1)
                setPatientId(e.target.value)
              }}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patient_code} — {p.full_name}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-slate-300">Title (optional)</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              placeholder="e.g. Blood panel July 2026"
            />
          </label>
        </div>
        <label className="block text-sm">
          <span className="text-slate-300">File (.txt, .md, .csv, .pdf)</span>
          <input
            type="file"
            required
            accept=".txt,.md,.csv,.pdf,.log,text/plain,application/pdf"
            onChange={(e) => setFile(e.target.files?.[0] || null)}
            className="mt-1 block w-full text-sm text-slate-400"
          />
        </label>
        <p className="text-xs text-slate-500">
          Tip: use sample file{' '}
          <code className="text-slate-400">backend/storage/samples/sample_blood_report.txt</code>
        </p>
        <button
          type="submit"
          disabled={uploading}
          className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
        >
          {uploading ? 'Uploading...' : 'Upload & summarize'}
        </button>
      </form>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {message && <p className="text-sm text-teal-300">{message}</p>}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="overflow-hidden rounded-2xl border border-slate-800 bg-slate-900/70">
          <div className="border-b border-slate-800 px-4 py-3 text-sm font-medium text-slate-300">
            Reports list
          </div>
          <div className="divide-y divide-slate-800">
            {loading && <p className="px-4 py-6 text-sm text-slate-500">Loading...</p>}
            {!loading && items.length === 0 && (
              <p className="px-4 py-6 text-sm text-slate-500">No reports yet.</p>
            )}
            {!loading &&
              items.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => openReport(r.id)}
                  className="block w-full px-4 py-3 text-left hover:bg-slate-950/50"
                >
                  <p className="text-sm text-slate-100">{r.title}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {r.patient_code} · {r.status} · source {r.summary_source}
                  </p>
                </button>
              ))}
          </div>
          {pagination && (
            <div className="flex items-center justify-between border-t border-slate-800 px-4 py-3 text-xs text-slate-500">
              <span>
                Page {pagination.page}/{pagination.total_pages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.total_pages}
                  onClick={() => setPage((p) => p + 1)}
                  className="disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-6 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-slate-300">Report detail</h2>
            {selected && user?.role !== 'patient' && (
              <button
                type="button"
                onClick={handleResummarize}
                disabled={summarizing}
                className="rounded-lg border border-slate-700 px-3 py-1.5 text-xs hover:border-teal-500 disabled:opacity-60"
              >
                {summarizing ? 'Summarizing...' : 'Re-run summary'}
              </button>
            )}
          </div>
          {!selected && <p className="text-sm text-slate-500">Select a report to view summary.</p>}
          {selected && (
            <>
              <div>
                <p className="text-lg text-slate-100">{selected.title}</p>
                <p className="text-xs text-slate-500">
                  {selected.file_name} · {selected.status} · {selected.summary_source}
                </p>
              </div>
              <div>
                <p className="text-xs uppercase tracking-wide text-teal-400">Gemini / coordinator summary</p>
                <p className="mt-2 text-sm leading-relaxed text-slate-300 whitespace-pre-wrap">
                  {selected.summary_text}
                </p>
              </div>
              {selected.extracted_text && (
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Extracted text</p>
                  <pre className="mt-2 max-h-64 overflow-auto rounded-xl border border-slate-800 bg-slate-950/60 p-3 text-xs text-slate-400 whitespace-pre-wrap">
                    {selected.extracted_text}
                  </pre>
                </div>
              )}
              <p className="text-xs text-amber-200/90">{selected.disclaimer}</p>
              <Link
                to="/app/doctor-dashboard"
                className="inline-block text-sm text-teal-400 hover:underline"
              >
                Open doctor desk →
              </Link>
            </>
          )}
        </section>
      </div>
    </main>
  )
}

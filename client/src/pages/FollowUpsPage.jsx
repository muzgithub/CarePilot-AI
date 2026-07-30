import { useEffect, useState } from 'react'
import {
  cancelFollowUp,
  completeFollowUp,
  createFollowUp,
  fetchAppointments,
  fetchFollowUps,
  fetchPatients,
  fetchPrescriptions,
  fetchUpcomingFollowUps,
  generateAppointmentReminder,
  generateMedicineReminders,
} from '../api/client'
import { useAuth } from '../context/AuthContext'

const CAN_GENERATE = ['admin', 'navigator', 'doctor']

export default function FollowUpsPage() {
  const { user } = useAuth()
  const canGenerate = CAN_GENERATE.includes(user?.role)
  const isPatient = user?.role === 'patient'

  const [upcoming, setUpcoming] = useState(null)
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState(null)
  const [page, setPage] = useState(1)
  const [type, setType] = useState('')
  const [status, setStatus] = useState('scheduled')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const [patients, setPatients] = useState([])
  const [prescriptions, setPrescriptions] = useState([])
  const [appointments, setAppointments] = useState([])
  const [rxId, setRxId] = useState('')
  const [apptId, setApptId] = useState('')

  const [manual, setManual] = useState({
    patient_id: '',
    type: 'medicine',
    title: '',
    message: '',
    due_at: '',
    medicine_name: '',
    dosage: '',
    frequency: '',
  })

  async function load(nextPage = page, nextType = type, nextStatus = status) {
    setLoading(true)
    setError('')
    try {
      const [listRes, upRes] = await Promise.all([
        fetchFollowUps({
          page: nextPage,
          perPage: 8,
          type: nextType || undefined,
          status: nextStatus || undefined,
        }),
        fetchUpcomingFollowUps(48),
      ])
      setItems(listRes?.data?.items || [])
      setPagination(listRes?.data?.pagination || null)
      setUpcoming(upRes?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load follow-ups')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(page, type, status)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, type, status])

  useEffect(() => {
    if (isPatient) return
    Promise.all([
      fetchPatients({ page: 1, perPage: 50 }),
      fetchPrescriptions({ page: 1, perPage: 20, status: 'issued' }),
      fetchAppointments({ page: 1, perPage: 20 }),
    ]).then(([pRes, rxRes, aRes]) => {
      setPatients(pRes?.data?.items || [])
      setPrescriptions((rxRes?.data?.items || []).filter((r) => r.status === 'issued'))
      setAppointments(
        (aRes?.data?.items || []).filter((a) => a.status === 'scheduled' || a.status === 'completed'),
      )
    })
  }, [isPatient])

  async function handleComplete(id) {
    setBusy(true)
    setError('')
    try {
      await completeFollowUp(id)
      setMessage('Reminder marked complete')
      await load(page, type, status)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Complete failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleCancel(id, number) {
    if (!window.confirm(`Cancel reminder ${number}?`)) return
    setBusy(true)
    setError('')
    try {
      await cancelFollowUp(id)
      setMessage('Reminder cancelled')
      await load(page, type, status)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Cancel failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleFromRx(e) {
    e.preventDefault()
    if (!rxId) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const res = await generateMedicineReminders(rxId)
      setMessage(`Created ${res?.data?.created_count ?? 0} medicine reminder(s)`)
      await load(1, type, status)
      setPage(1)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Generate failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleFromAppt(e) {
    e.preventDefault()
    if (!apptId) return
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const res = await generateAppointmentReminder(apptId)
      setMessage(`Created ${res?.data?.reminder?.reminder_number || 'appointment reminder'}`)
      await load(1, type, status)
      setPage(1)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Generate failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleManual(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const payload = {
        type: manual.type,
        title: manual.title,
        message: manual.message || null,
        due_at: manual.due_at,
        medicine_name: manual.medicine_name || null,
        dosage: manual.dosage || null,
        frequency: manual.frequency || null,
      }
      if (!isPatient) payload.patient_id = String(manual.patient_id)
      const res = await createFollowUp(payload)
      setMessage(`Created ${res?.data?.reminder?.reminder_number}`)
      setManual({
        patient_id: '',
        type: 'medicine',
        title: '',
        message: '',
        due_at: '',
        medicine_name: '',
        dosage: '',
        frequency: '',
      })
      await load(1, type, status)
      setPage(1)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Create failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Reminders</h1>
        <p className="mt-2 text-slate-400">Medicine and appointment reminders</p>
      </div>

      {message && <p className="text-sm text-teal-300">{message}</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium text-slate-300">Upcoming (48h)</h2>
          <p className="text-xs text-amber-200">
            Due now: {upcoming?.due_now_count ?? 0}
          </p>
        </div>
        {(upcoming?.items || []).length === 0 && (
          <p className="text-sm text-slate-500">No upcoming reminders.</p>
        )}
        <div className="space-y-2">
          {(upcoming?.items || []).slice(0, 5).map((r) => (
            <div
              key={r.id}
              className={`rounded-xl border px-4 py-3 ${
                r.is_urgent || r.type === 'revisit'
                  ? 'border-rose-600/70 bg-rose-950/40'
                  : r.is_due
                    ? 'border-amber-500/30 bg-amber-500/5'
                    : 'border-slate-800 bg-slate-950/40'
              }`}
            >
              {(r.is_urgent || r.type === 'revisit') && (
                <p className="mb-1 text-xs font-semibold uppercase text-rose-400">Revisit alert</p>
              )}
              <p className="text-sm font-medium text-slate-100">{r.title}</p>
              <p className="text-xs text-slate-500">
                {r.type} · due {r.due_at} · {r.patient_code}
              </p>
            </div>
          ))}
        </div>
      </section>

      {canGenerate && (
        <div className="grid gap-4 lg:grid-cols-2">
          <form
            onSubmit={handleFromRx}
            className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
          >
            <h2 className="text-sm font-medium text-slate-300">Medicine reminders from Rx</h2>
            <select
              required
              value={rxId}
              onChange={(e) => setRxId(e.target.value)}
              className="field w-full"
            >
              <option value="">Select issued prescription...</option>
              {prescriptions.map((rx) => (
                <option key={rx.id} value={rx.id}>
                  {rx.prescription_number} — {rx.patient_name}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-teal-500 px-3 py-2 text-sm font-medium text-slate-950 disabled:opacity-60"
            >
              Generate medicine reminders
            </button>
          </form>

          <form
            onSubmit={handleFromAppt}
            className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
          >
            <h2 className="text-sm font-medium text-slate-300">Appointment reminder</h2>
            <select
              required
              value={apptId}
              onChange={(e) => setApptId(e.target.value)}
              className="field w-full"
            >
              <option value="">Select appointment...</option>
              {appointments.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.appointment_number} — {a.patient_name || a.scheduled_at}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg border border-teal-500/40 px-3 py-2 text-sm text-teal-300 disabled:opacity-60"
            >
              Generate appointment reminder
            </button>
          </form>
        </div>
      )}

      <form
        onSubmit={handleManual}
        className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
      >
        <h2 className="text-sm font-medium text-slate-300">Create reminder manually</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {!isPatient && (
            <select
              required
              value={manual.patient_id}
              onChange={(e) => setManual((m) => ({ ...m, patient_id: e.target.value }))}
              className="field"
            >
              <option value="">Patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patient_code} — {p.full_name}
                </option>
              ))}
            </select>
          )}
          <select
            value={manual.type}
            onChange={(e) => setManual((m) => ({ ...m, type: e.target.value }))}
            className="field"
          >
            <option value="medicine">medicine</option>
            <option value="appointment">appointment</option>
            <option value="revisit">revisit</option>
          </select>
          <input
            required
            value={manual.title}
            onChange={(e) => setManual((m) => ({ ...m, title: e.target.value }))}
            placeholder="Title"
            className="field sm:col-span-2"
          />
          <input
            required
            type="datetime-local"
            value={manual.due_at}
            onChange={(e) => setManual((m) => ({ ...m, due_at: e.target.value }))}
            className="field"
          />
          {manual.type === 'medicine' && (
            <>
              <input
                value={manual.medicine_name}
                onChange={(e) => setManual((m) => ({ ...m, medicine_name: e.target.value }))}
                placeholder="Medicine name"
                className="field"
              />
              <input
                value={manual.dosage}
                onChange={(e) => setManual((m) => ({ ...m, dosage: e.target.value }))}
                placeholder="Dosage"
                className="field"
              />
              <input
                value={manual.frequency}
                onChange={(e) => setManual((m) => ({ ...m, frequency: e.target.value }))}
                placeholder="Frequency"
                className="field"
              />
            </>
          )}
          <textarea
            rows={2}
            value={manual.message}
            onChange={(e) => setManual((m) => ({ ...m, message: e.target.value }))}
            placeholder="Message (optional)"
            className="field sm:col-span-2"
          />
        </div>
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-60"
        >
          Create reminder
        </button>
      </form>

      <section className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <select
            value={type}
            onChange={(e) => {
              setPage(1)
              setType(e.target.value)
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="">All types</option>
            <option value="medicine">medicine</option>
            <option value="appointment">appointment</option>
            <option value="revisit">revisit</option>
          </select>
          <select
            value={status}
            onChange={(e) => {
              setPage(1)
              setStatus(e.target.value)
            }}
            className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
          >
            <option value="">All statuses</option>
            <option value="scheduled">scheduled</option>
            <option value="completed">completed</option>
            <option value="cancelled">cancelled</option>
          </select>
        </div>

        {loading ? (
          <p className="text-slate-400">Loading...</p>
        ) : (
          <div className="space-y-3">
            {items.map((r) => (
              <article
                key={r.id}
                className={`rounded-2xl border px-4 py-3 ${
                  r.is_urgent || r.type === 'revisit'
                    ? 'border-rose-600/60 bg-rose-950/30'
                    : 'border-slate-800 bg-slate-900/70'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    {(r.is_urgent || r.type === 'revisit') && (
                      <p className="mb-1 text-xs font-semibold uppercase text-rose-400">
                        Revisit alert
                      </p>
                    )}
                    <p className="font-mono text-xs text-teal-300">{r.reminder_number}</p>
                    <p className="font-medium text-slate-100">{r.title}</p>
                    <p className="mt-1 text-sm text-slate-400">{r.message}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {r.type}
                      {r.is_due ? ' · DUE' : ''} · {r.status} · due {r.due_at} ·{' '}
                      {r.patient_code}
                      {r.prescription_number ? ` · ${r.prescription_number}` : ''}
                      {r.appointment_number ? ` · ${r.appointment_number}` : ''}
                    </p>
                  </div>
                  {r.status === 'scheduled' && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleComplete(r.id)}
                        className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-medium text-slate-950"
                      >
                        Complete
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleCancel(r.id, r.reminder_number)}
                        className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  )}
                </div>
              </article>
            ))}
            {items.length === 0 && <p className="text-slate-500">No reminders found.</p>}
          </div>
        )}

        {pagination && (
          <div className="flex items-center gap-3 text-sm text-slate-400">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-700 px-2 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <span>
              Page {pagination.page} / {pagination.total_pages}
            </span>
            <button
              type="button"
              disabled={page >= pagination.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-slate-700 px-2 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </section>

      <style>{`
        .field {
          border-radius: 0.5rem;
          border: 1px solid rgb(51 65 85);
          background: rgb(2 6 23);
          padding: 0.5rem 0.75rem;
          font-size: 0.875rem;
          outline: none;
          width: 100%;
        }
        .field:focus { border-color: rgb(20 184 166); }
      `}</style>
    </main>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  bookAppointment,
  fetchAppointmentSlots,
  fetchDoctors,
  fetchMyAssignment,
  fetchPatients,
} from '../api/client'
import { useAuth } from '../context/AuthContext'

function todayISO() {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function dateFromScheduled(value) {
  if (!value) return null
  const raw = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(raw)) return raw.slice(0, 10)
  const d = new Date(raw)
  if (Number.isNaN(d.getTime())) return null
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

function normalizeSlotKey(value) {
  if (!value) return ''
  const raw = String(value).trim().replace('T', ' ')
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}/.test(raw)) return raw.slice(0, 16)
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return raw.slice(0, 16)
  const pad = (n) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export default function AppointmentBookPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { user } = useAuth()
  const [patients, setPatients] = useState([])
  const [doctors, setDoctors] = useState([])
  const [patientId, setPatientId] = useState('')
  const [doctorId, setDoctorId] = useState(() => searchParams.get('doctor_id') || '')
  const [date, setDate] = useState(() => searchParams.get('date') || dateFromScheduled(searchParams.get('scheduled_at')) || todayISO())
  const [preferredSlot, setPreferredSlot] = useState(() => normalizeSlotKey(searchParams.get('scheduled_at') || searchParams.get('slot') || ''))
  const [slotsData, setSlotsData] = useState(null)
  const [selectedSlot, setSelectedSlot] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [booking, setBooking] = useState(false)
  const [assignmentHint, setAssignmentHint] = useState('')

  useEffect(() => {
    let active = true
    const qDoctor = searchParams.get('doctor_id') || ''
    Promise.all([
      fetchPatients({ page: 1, perPage: 50 }),
      fetchDoctors({ page: 1, perPage: 50 }),
      user?.role === 'patient' && !qDoctor ? fetchMyAssignment().catch(() => null) : Promise.resolve(null),
    ])
      .then(([pRes, dRes, aRes]) => {
        if (!active) return
        const pItems = pRes?.data?.items || []
        const dItems = dRes?.data?.items || []
        setPatients(pItems)
        setDoctors(dItems)
        if (user?.role === 'patient' && pItems.length >= 1) {
          setPatientId(String(pItems[0].id))
        }
        if (!qDoctor) {
          const assignedId = aRes?.data?.assignment?.doctor_id
          if (assignedId && dItems.some((d) => String(d.id) === String(assignedId))) {
            setDoctorId(String(assignedId))
            setAssignmentHint(
              aRes.data.assignment.doctor_name
                ? `Prefilling your assigned clinician: ${aRes.data.assignment.doctor_name}`
                : 'Prefilling your assigned clinician',
            )
          }
        }
      })
      .catch((err) => {
        if (active) {
          setError(err?.response?.data?.message || err.message || 'Failed to load lists')
        }
      })
    return () => {
      active = false
    }
  }, [user?.role, searchParams])

  useEffect(() => {
    if (!doctorId || !date) {
      setSlotsData(null)
      setSelectedSlot('')
      return
    }
    let active = true
    setLoadingSlots(true)
    setSelectedSlot('')
    setError('')
    fetchAppointmentSlots(doctorId, date)
      .then((res) => {
        if (!active) return
        const data = res?.data ?? null
        setSlotsData(data)
        if (preferredSlot) {
          const match = (data?.slots || []).find(
            (s) => s.available && normalizeSlotKey(s.start) === preferredSlot,
          )
          if (match) setSelectedSlot(match.start)
        }
      })
      .catch((err) => {
        if (active) {
          setSlotsData(null)
          setError(err?.response?.data?.message || err.message || 'Failed to load slots')
        }
      })
      .finally(() => {
        if (active) setLoadingSlots(false)
      })
    return () => {
      active = false
    }
  }, [doctorId, date, preferredSlot])

  const availableSlots = useMemo(
    () => (slotsData?.slots || []).filter((s) => s.available),
    [slotsData],
  )

  async function handleBook(e) {
    e.preventDefault()
    setBooking(true)
    setError('')
    setMessage('')
    try {
      const res = await bookAppointment({
        patient_id: String(patientId),
        doctor_id: String(doctorId),
        scheduled_at: selectedSlot,
        notes: notes || null,
      })
      const number = res?.data?.appointment?.appointment_number
      setMessage(`Booked ${number}`)
      navigate('/app/appointments', { replace: true })
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Booking failed')
    } finally {
      setBooking(false)
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Book a visit</h1>
        <Link
          to="/app/appointments"
          className="mt-1 inline-block text-sm text-teal-400 hover:underline"
        >
          ← Back to appointments
        </Link>
        {assignmentHint && (
          <p className="mt-2 text-xs text-slate-400">{assignmentHint}</p>
        )}
      </div>

      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-sm text-rose-200">
          {error}
        </div>
      )}
      {message && (
        <div className="rounded-xl border border-teal-500/40 bg-teal-500/10 px-4 py-3 text-sm text-teal-100">
          {message}
        </div>
      )}

      <form onSubmit={handleBook} className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
        {user?.role !== 'patient' && (
          <label className="block space-y-1 text-sm">
            <span className="text-slate-400">Patient</span>
            <select
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              required
            >
              <option value="">Select patient</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.patient_code})
                </option>
              ))}
            </select>
          </label>
        )}

        <label className="block space-y-1 text-sm">
          <span className="text-slate-400">Doctor</span>
          <select
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            value={doctorId}
            onChange={(e) => {
              setDoctorId(e.target.value)
              setPreferredSlot('')
              setAssignmentHint('')
            }}
            required
          >
            <option value="">Select doctor</option>
            {doctors.map((d) => (
              <option key={d.id} value={d.id}>
                {d.full_name}
                {d.department ? ` · ${d.department}` : ''}
              </option>
            ))}
          </select>
        </label>

        <label className="block space-y-1 text-sm">
          <span className="text-slate-400">Date</span>
          <input
            type="date"
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            value={date}
            min={todayISO()}
            onChange={(e) => {
              setDate(e.target.value)
              setPreferredSlot('')
            }}
            required
          />
        </label>

        <div className="space-y-2">
          <p className="text-sm text-slate-400">Available slots</p>
          {loadingSlots && <p className="text-xs text-slate-500">Loading slots…</p>}
          {!loadingSlots && doctorId && availableSlots.length === 0 && (
            <p className="text-xs text-slate-500">No open slots for this date.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {availableSlots.map((s) => (
              <button
                key={s.start}
                type="button"
                onClick={() => setSelectedSlot(s.start)}
                className={`rounded-lg border px-3 py-1.5 text-xs ${
                  selectedSlot === s.start
                    ? 'border-teal-400 bg-teal-500/20 text-teal-100'
                    : 'border-slate-700 text-slate-300 hover:border-slate-500'
                }`}
              >
                {s.label || s.start}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1 text-sm">
          <span className="text-slate-400">Notes (optional)</span>
          <textarea
            className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </label>

        <button
          type="submit"
          disabled={booking || !patientId || !doctorId || !selectedSlot}
          className="rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-medium text-slate-950 disabled:opacity-50"
        >
          {booking ? 'Booking…' : 'Confirm booking'}
        </button>
      </form>
    </main>
  )
}

import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  bookInterviewSuggestion,
  fetchAppointmentSlots,
  fetchHealthInterview,
  fetchInterviewDoctorSuggestions,
} from '../api/client'
import GlassLoader from '../components/GlassLoader'
import { useAuth } from '../context/AuthContext'
import { llmSourceBadgeClass, llmSourceLabel } from '../lib/llmSourceLabel'

const DISCLAIMER =
  'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'

function money(n) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 0,
  }).format(Number(n || 0))
}

export default function InterviewSuggestBookPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [interview, setInterview] = useState(null)
  const [payload, setPayload] = useState(null)
  const [manualDoctorId, setManualDoctorId] = useState('')
  const [manualDate, setManualDate] = useState('')
  const [manualSlots, setManualSlots] = useState([])
  const [manualSlot, setManualSlot] = useState('')
  const [slotsLoading, setSlotsLoading] = useState(false)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [ivRes, sugRes] = await Promise.all([
        fetchHealthInterview(id),
        fetchInterviewDoctorSuggestions(id, { days: 10, limit: 6 }),
      ])
      setInterview(ivRes?.data?.interview || null)
      setPayload(sugRes?.data || null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not load suggestions')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  const doctors = payload?.suggested_doctors || []
  const recommendation = payload?.recommendation

  const tomorrow = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() + 1)
    return d.toISOString().slice(0, 10)
  }, [])

  useEffect(() => {
    if (!manualDoctorId || !manualDate) {
      setManualSlots([])
      setManualSlot('')
      return
    }
    let active = true
    setSlotsLoading(true)
    fetchAppointmentSlots(manualDoctorId, manualDate)
      .then((res) => {
        if (!active) return
        const open = (res?.data?.slots || []).filter((s) => s.available)
        setManualSlots(open)
        setManualSlot(open[0]?.start || '')
      })
      .catch((err) => {
        if (!active) return
        setManualSlots([])
        setManualSlot('')
        setError(err?.response?.data?.message || err.message || 'Could not load slots')
      })
      .finally(() => {
        if (active) setSlotsLoading(false)
      })
    return () => {
      active = false
    }
  }, [manualDoctorId, manualDate])

  async function handleAutoBook(doctor) {
    setBusyId(doctor.id)
    setError('')
    setMessage('')
    try {
      const res = await bookInterviewSuggestion(id, {
        doctor_id: doctor.id,
        mode: 'auto',
      })
      const appt = res?.data?.appointment
      setMessage(
        `Booked ${appt?.appointment_number || 'visit'} with ${doctor.full_name} at ${
          appt?.scheduled_at || doctor.next_slot?.start || ''
        }`,
      )
      setTimeout(() => navigate('/app/appointments', { replace: true }), 900)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Auto-book failed')
    } finally {
      setBusyId('')
    }
  }

  function openManual(doctor) {
    setManualDoctorId(String(doctor.id))
    setManualDate(doctor.next_slot?.date || tomorrow)
    setManualSlot(doctor.next_slot?.start || '')
    setError('')
    setMessage('')
    window.scrollTo({ top: document.body.scrollHeight, behavior: 'smooth' })
  }

  async function handleManualBook(e) {
    e.preventDefault()
    if (!manualDoctorId || !manualSlot) {
      setError('Pick a doctor, date, and available time.')
      return
    }
    setBusyId('manual')
    setError('')
    setMessage('')
    try {
      const doctor = doctors.find((d) => String(d.id) === String(manualDoctorId))
      const res = await bookInterviewSuggestion(id, {
        doctor_id: manualDoctorId,
        mode: 'manual',
        scheduled_at: manualSlot,
      })
      const appt = res?.data?.appointment
      setMessage(
        `Booked ${appt?.appointment_number || 'visit'} with ${
          doctor?.full_name || 'doctor'
        }`,
      )
      setTimeout(() => navigate('/app/appointments', { replace: true }), 900)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Booking failed')
    } finally {
      setBusyId('')
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Suggested doctors & book</h1>
        <p className="mt-1 text-sm text-slate-400">
          Based on your symptoms, here are clinicians and open slots. Choose auto-book or pick a
          time.
        </p>
        <div className="mt-2 flex flex-wrap gap-3 text-sm">
          <Link to={`/app/health-interviews/${id}`} className="text-teal-400 hover:underline">
            View interview
          </Link>
          <Link to="/app/appointments/book" className="text-slate-400 hover:underline">
            Classic book page
          </Link>
        </div>
      </div>

      <div className="rounded-xl border border-amber-700/40 bg-amber-950/20 px-4 py-3 text-sm text-amber-200">
        {DISCLAIMER}
      </div>

      {loading && <GlassLoader variant="list" label="Finding matching doctors…" />}
      {error && <p className="text-sm text-red-400">{error}</p>}
      {message && <p className="text-sm text-teal-300">{message}</p>}

      {!loading && recommendation && (
        <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-2">
          <p className="text-xs uppercase tracking-wide text-teal-400 font-semibold">
            Suggested department
          </p>
          <h2 className="text-lg font-medium text-slate-100">
            {recommendation.department || payload?.suggested_department || 'General'}
          </h2>
          {recommendation.reason && (
            <p className="text-sm text-slate-400">{recommendation.reason}</p>
          )}
          <p className="text-xs text-slate-500">
            Priority: {recommendation.priority || 'normal'}
            {recommendation.source ? (
              <>
                {' '}
                · source:{' '}
                <span className={`rounded px-1.5 py-0.5 ${llmSourceBadgeClass(recommendation.source)}`}>
                  {llmSourceLabel(recommendation.source)}
                </span>
              </>
            ) : null}
            {interview?.patient_code ? ` · ${interview.patient_code}` : ''}
          </p>
          {recommendation.source === 'rules' && (
            <p className="text-xs text-amber-300/90">
              Using rules engine — LLM quota unavailable or not configured.
            </p>
          )}
        </section>
      )}

      {!loading && (
        <section className="space-y-3">
          <h2 className="text-sm font-medium text-slate-300">
            Doctors in {payload?.suggested_department || recommendation?.department || 'suggested department'}
          </h2>
          {doctors.length === 0 && (
            <p className="text-sm text-slate-500">
              {payload?.empty_reason === 'no_doctors_in_department'
                ? `No doctors are currently rostered in ${
                    payload?.suggested_department || 'this department'
                  }. Contact the clinic or use the classic book page.`
                : 'No matching doctors found for the suggested department. You can still use the classic book page.'}
            </p>
          )}
          {doctors.map((d) => (
            <article
              key={d.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/60 p-4 space-y-3"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium text-slate-100">{d.full_name}</p>
                  <p className="text-sm text-slate-400">
                    {d.department}
                    {d.specialization ? ` · ${d.specialization}` : ''}
                  </p>
                  <p className="text-xs text-slate-500 mt-1">
                    Fee {money(d.consultation_fee)}
                    {d.doctor_code ? ` · ${d.doctor_code}` : ''}
                  </p>
                </div>
                <div className="text-right text-sm">
                  {d.next_slot ? (
                    <>
                      <p className="text-teal-300 font-medium">Next: {d.next_slot.day_label}</p>
                      <p className="text-slate-400">{d.next_slot.label}</p>
                    </>
                  ) : (
                    <p className="text-amber-300">No open slots soon</p>
                  )}
                </div>
              </div>

              {d.next_slots?.length > 1 && (
                <p className="text-xs text-slate-500">
                  Also:{' '}
                  {d.next_slots
                    .slice(1, 4)
                    .map((s) => `${s.day_label} ${s.label}`)
                    .join(' · ')}
                </p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={Boolean(busyId) || !d.has_availability}
                  onClick={() => handleAutoBook(d)}
                  className="rounded-lg bg-teal-500 px-3 py-2 text-sm font-medium text-slate-950 disabled:opacity-50"
                >
                  {busyId === d.id ? 'Booking...' : 'Auto-book next slot'}
                </button>
                <button
                  type="button"
                  disabled={Boolean(busyId)}
                  onClick={() => openManual(d)}
                  className="rounded-lg border border-teal-500/40 px-3 py-2 text-sm text-teal-300 hover:bg-teal-500/10 disabled:opacity-50"
                >
                  Manual book
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {manualDoctorId && (
        <form
          onSubmit={handleManualBook}
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
        >
          <h2 className="text-sm font-medium text-slate-300">Manual book</h2>
          <p className="text-xs text-slate-500">
            Doctor:{' '}
            {doctors.find((d) => String(d.id) === String(manualDoctorId))?.full_name ||
              manualDoctorId}
          </p>
          <label className="block text-sm">
            <span className="text-slate-400">Date</span>
            <input
              type="date"
              required
              min={new Date().toISOString().slice(0, 10)}
              value={manualDate}
              onChange={(e) => setManualDate(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            />
          </label>
          <div>
            <p className="text-sm text-slate-400 mb-2">Available times</p>
            {slotsLoading && <p className="text-xs text-slate-500">Loading slots...</p>}
            {!slotsLoading && manualSlots.length === 0 && (
              <p className="text-xs text-amber-300">No open slots on this date.</p>
            )}
            <div className="flex flex-wrap gap-2">
              {manualSlots.map((s) => (
                <button
                  key={s.start}
                  type="button"
                  onClick={() => setManualSlot(s.start)}
                  className={`rounded-lg border px-3 py-1.5 text-sm ${
                    manualSlot === s.start
                      ? 'border-teal-500 bg-teal-500/15 text-teal-200'
                      : 'border-slate-700 text-slate-300'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </div>
          <button
            type="submit"
            disabled={busyId === 'manual' || !manualSlot}
            className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 disabled:opacity-50"
          >
            {busyId === 'manual' ? 'Booking...' : 'Confirm manual booking'}
          </button>
        </form>
      )}

      {user?.role === 'patient' && (
        <p className="text-xs text-slate-500">
          Auto-book assigns this doctor to you and books the earliest open slot. Doctor fee is
          created after the visit is completed.
        </p>
      )}
    </main>
  )
}

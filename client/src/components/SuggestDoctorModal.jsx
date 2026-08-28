import { useEffect, useState } from 'react'
import {
  fetchAppointmentSlots,
  fetchSuggestableDoctors,
  suggestAndBookDoctor,
} from '../api/client'
import { useLanguage } from '../context/LanguageContext'

function todayYmd() {
  return new Date().toISOString().slice(0, 10)
}

/**
 * After a visit: suggest another doctor and optionally book their slot.
 * Referred doctor can then see prior lab reports.
 */
export default function SuggestDoctorModal({ patient, sourceAppointment, onClose, onDone }) {
  const { t } = useLanguage()
  const [doctors, setDoctors] = useState([])
  const [toDoctorId, setToDoctorId] = useState('')
  const [reason, setReason] = useState('')
  const [date, setDate] = useState(todayYmd())
  const [slots, setSlots] = useState([])
  const [selectedSlot, setSelectedSlot] = useState('')
  const [bookNow, setBookNow] = useState(true)
  const [busy, setBusy] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!patient?.id) return
    let active = true
    setLoading(true)
    fetchSuggestableDoctors(patient.id)
      .then((res) => {
        if (active) setDoctors(res?.data?.items || [])
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.message || err.message || 'Failed to load doctors')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [patient?.id])

  useEffect(() => {
    if (!toDoctorId || !date || !bookNow) {
      setSlots([])
      return
    }
    let active = true
    fetchAppointmentSlots(toDoctorId, date)
      .then((res) => {
        if (!active) return
        setSlots((res?.data?.slots || []).filter((s) => s.available))
        setSelectedSlot('')
      })
      .catch(() => {
        if (active) setSlots([])
      })
    return () => {
      active = false
    }
  }, [toDoctorId, date, bookNow])

  async function handleSubmit(e) {
    e.preventDefault()
    if (!toDoctorId) {
      setError('Pick a doctor to suggest')
      return
    }
    if (bookNow && !selectedSlot) {
      setError('Pick an available slot, or uncheck “Book visit now”')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await suggestAndBookDoctor({
        patient_id: patient.id,
        to_doctor_id: toDoctorId,
        reason: reason || undefined,
        source_appointment_id: sourceAppointment?.id || undefined,
        scheduled_at: bookNow ? selectedSlot : undefined,
      })
      onDone?.(res?.data)
      onClose?.()
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Referral failed')
    } finally {
      setBusy(false)
    }
  }

  if (!patient) return null

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="dialog">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--cp-border)] bg-[var(--cp-bg-elevated)] p-5 shadow-xl">
        <h2 className="text-lg font-semibold">{t('suggestDoctor')}</h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
          {patient.full_name} ({patient.patient_code})
          {sourceAppointment?.appointment_number
            ? ` · after ${sourceAppointment.appointment_number}`
            : ''}
        </p>
        <p className="mt-2 text-xs" style={{ color: 'var(--cp-faint)' }}>
          The referred doctor can open this patient and see prior lab reports from other doctors.
        </p>

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <label className="block text-sm">
            Suggest doctor
            <select
              required
              value={toDoctorId}
              onChange={(e) => setToDoctorId(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[var(--cp-border)] bg-[var(--cp-bg)] px-3 py-2"
            >
              <option value="">{loading ? t('loading') : 'Select doctor...'}</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.full_name} · {d.department} ({d.doctor_code})
                </option>
              ))}
            </select>
          </label>

          <label className="block text-sm">
            Reason / note
            <textarea
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={2}
              className="mt-1 w-full rounded-lg border border-[var(--cp-border)] bg-[var(--cp-bg)] px-3 py-2"
              placeholder="e.g. Needs cardiology review after first visit"
            />
          </label>

          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={bookNow} onChange={(e) => setBookNow(e.target.checked)} />
            Book visit now with suggested doctor
          </label>

          {bookNow && (
            <>
              <label className="block text-sm">
                Date
                <input
                  type="date"
                  min={todayYmd()}
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-[var(--cp-border)] bg-[var(--cp-bg)] px-3 py-2"
                />
              </label>
              <div className="max-h-40 space-y-1 overflow-y-auto">
                {slots.length === 0 && (
                  <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
                    No open slots this day.
                  </p>
                )}
                {slots.map((s) => (
                  <button
                    key={s.start}
                    type="button"
                    onClick={() => setSelectedSlot(s.start)}
                    className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
                      selectedSlot === s.start
                        ? 'bg-[var(--cp-accent)] text-[var(--cp-accent-ink)]'
                        : 'bg-[var(--cp-bg-soft)]'
                    }`}
                  >
                    {s.label || s.start}
                  </button>
                ))}
              </div>
            </>
          )}

          {error && <p className="text-sm text-red-400">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className="cp-btn" onClick={onClose} disabled={busy}>
              {t('cancel')}
            </button>
            <button type="submit" className="cp-btn cp-btn-primary" disabled={busy}>
              {busy ? '...' : bookNow ? t('suggestAndBook') : t('suggestDoctor')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

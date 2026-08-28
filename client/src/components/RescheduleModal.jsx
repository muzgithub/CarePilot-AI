import { useEffect, useState } from 'react'
import { fetchAppointmentSlots, rescheduleAppointment } from '../api/client'
import { useLanguage } from '../context/LanguageContext'

function todayYmd() {
  const d = new Date()
  return d.toISOString().slice(0, 10)
}

export default function RescheduleModal({ appointment, onClose, onSaved }) {
  const { t } = useLanguage()
  const [date, setDate] = useState(todayYmd())
  const [slots, setSlots] = useState([])
  const [selected, setSelected] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loadingSlots, setLoadingSlots] = useState(false)

  useEffect(() => {
    if (!appointment?.doctor_id || !date) return
    let active = true
    setLoadingSlots(true)
    setSelected('')
    fetchAppointmentSlots(appointment.doctor_id, date)
      .then((res) => {
        if (!active) return
        const list = (res?.data?.slots || []).filter((s) => s.available)
        setSlots(list)
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.message || err.message || 'Slots failed')
      })
      .finally(() => {
        if (active) setLoadingSlots(false)
      })
    return () => {
      active = false
    }
  }, [appointment?.doctor_id, date])

  async function handleSave() {
    if (!selected) {
      setError('Pick an available slot')
      return
    }
    setBusy(true)
    setError('')
    try {
      await rescheduleAppointment(appointment.id, { scheduled_at: selected })
      onSaved?.()
      onClose?.()
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Reschedule failed')
    } finally {
      setBusy(false)
    }
  }

  if (!appointment) return null

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4" role="dialog">
      <div className="w-full max-w-md rounded-2xl border border-[var(--cp-border)] bg-[var(--cp-bg-elevated)] p-5 shadow-xl">
        <h2 className="text-lg font-semibold">{t('reschedule')}</h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
          {appointment.appointment_number} · {appointment.doctor_name || appointment.patient_name}
        </p>

        <label className="mt-4 block text-sm">
          Date
          <input
            type="date"
            value={date}
            min={todayYmd()}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-[var(--cp-border)] bg-[var(--cp-bg)] px-3 py-2"
          />
        </label>

        <div className="mt-3 max-h-48 space-y-1 overflow-y-auto">
          {loadingSlots && <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>Loading slots...</p>}
          {!loadingSlots && slots.length === 0 && (
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>No open slots this day.</p>
          )}
          {slots.map((s) => (
            <button
              key={s.start}
              type="button"
              onClick={() => setSelected(s.start)}
              className={`block w-full rounded-lg px-3 py-2 text-left text-sm ${
                selected === s.start ? 'bg-[var(--cp-accent)] text-[var(--cp-accent-ink)]' : 'bg-[var(--cp-bg-soft)]'
              }`}
            >
              {s.label || s.start}
            </button>
          ))}
        </div>

        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}

        <div className="mt-4 flex justify-end gap-2">
          <button type="button" className="cp-btn" onClick={onClose} disabled={busy}>
            {t('cancel')}
          </button>
          <button type="button" className="cp-btn cp-btn-primary" onClick={handleSave} disabled={busy}>
            {busy ? '...' : t('reschedule')}
          </button>
        </div>
      </div>
    </div>
  )
}

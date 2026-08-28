import { useState } from 'react'
import { completeAppointment, rewriteAppointmentDiscussion } from '../api/client'
import { useLanguage } from '../context/LanguageContext'

/**
 * Doctor marks patient attended: discussion notes, AI rewrite, optional revisit date.
 * Guided path: Complete + Issue Rx continues to new prescription.
 */
export default function VisitAttendanceModal({ appointment, onClose, onSaved }) {
  const { t } = useLanguage()
  const [discussionRaw, setDiscussionRaw] = useState('')
  const [discussionSummary, setDiscussionSummary] = useState('')
  const [summarySource, setSummarySource] = useState('')
  const [revisitOn, setRevisitOn] = useState('')
  const [revisitNotes, setRevisitNotes] = useState('')
  const [rewriteWithAi, setRewriteWithAi] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  if (!appointment) return null

  async function handleRewrite() {
    if (!discussionRaw.trim()) {
      setError('Write discussion notes before asking AI to rewrite.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await rewriteAppointmentDiscussion(appointment.id, {
        discussion_raw: discussionRaw,
        save: false,
      })
      const data = res?.data ?? res
      setDiscussionSummary(data?.discussion_summary || '')
      setSummarySource(data?.summary_source || '')
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Rewrite failed')
    } finally {
      setBusy(false)
    }
  }

  async function saveVisit(continueToRx = false) {
    setBusy(true)
    setError('')
    try {
      const payload = {
        discussion_raw: discussionRaw.trim() || undefined,
        discussion_summary: discussionSummary.trim() || undefined,
        rewrite_with_ai: rewriteWithAi && discussionRaw.trim() && !discussionSummary.trim(),
        suggested_revisit_on: revisitOn || undefined,
        revisit_notes: revisitNotes.trim() || undefined,
      }
      const res = await completeAppointment(appointment.id, payload)
      const appt = res?.data?.appointment || res?.data
      onClose?.()
      onSaved?.(appt, { continueToRx })
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not save visit')
    } finally {
      setBusy(false)
    }
  }

  async function handleSubmit(e) {
    e.preventDefault()
    await saveVisit(false)
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 shadow-xl"
        role="dialog"
        aria-labelledby="visit-attend-title"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div>
            <h2 id="visit-attend-title" className="text-lg font-semibold text-slate-100">
              Patient attended
            </h2>
            <p className="mt-1 text-sm text-slate-400">
              {appointment.patient_name} · {appointment.appointment_number}
              {appointment.fee != null ? ` · Doctor fee ₹${Number(appointment.fee).toFixed(2)}` : ''}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Completing the visit creates a Doctor fee bill for the patient to pay.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-200"
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm">
            <span className="text-slate-300">Discussion with patient</span>
            <textarea
              value={discussionRaw}
              onChange={(e) => setDiscussionRaw(e.target.value)}
              rows={4}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              placeholder="What you discussed - symptoms reviewed, advice given, next steps..."
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleRewrite}
              className="rounded-lg border border-teal-700/60 bg-teal-950/40 px-3 py-1.5 text-sm text-teal-300 hover:bg-teal-900/40 disabled:opacity-50"
            >
              AI rewrite summary
            </button>
            <label className="flex items-center gap-2 text-xs text-slate-400">
              <input
                type="checkbox"
                checked={rewriteWithAi}
                onChange={(e) => setRewriteWithAi(e.target.checked)}
              />
              Auto-rewrite on submit if no summary yet
            </label>
          </div>

          {discussionSummary && (
            <label className="block text-sm">
              <span className="text-slate-300">
                Rewritten summary
                {summarySource ? ` (${summarySource})` : ''}
              </span>
              <textarea
                value={discussionSummary}
                onChange={(e) => setDiscussionSummary(e.target.value)}
                rows={4}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100"
              />
            </label>
          )}

          <div className="rounded-xl border border-rose-900/50 bg-rose-950/20 p-4 space-y-3">
            <p className="text-sm font-medium text-rose-300">Suggest a revisit</p>
            <p className="text-xs text-rose-200/70">
              Patient gets an urgent alert and reminder for this date.
            </p>
            <label className="block text-sm">
              <span className="text-slate-300">Revisit date</span>
              <input
                type="date"
                value={revisitOn}
                onChange={(e) => setRevisitOn(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </label>
            <label className="block text-sm">
              <span className="text-slate-300">Revisit note (optional)</span>
              <input
                value={revisitNotes}
                onChange={(e) => setRevisitNotes(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                placeholder="e.g. Bring latest lab report"
              />
            </label>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <p className="text-xs text-slate-500">
            This recommendation is not a medical diagnosis. Please consult a licensed healthcare
            professional.
          </p>

          <div className="flex flex-wrap justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 px-4 py-2 text-sm text-slate-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg border border-teal-600/60 px-4 py-2 text-sm text-teal-200 hover:bg-teal-950/40 disabled:opacity-50"
            >
              {busy ? 'Saving...' : 'Complete visit'}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => saveVisit(true)}
              className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-50"
            >
              {busy ? 'Saving...' : t('completeAndRx')}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

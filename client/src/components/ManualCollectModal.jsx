import Icon from './Icon'
import { useState } from 'react'
import { formatINR } from '../lib/currency'

const DESK_METHODS = [
  { id: 'cash', label: 'Cash', icon: '💵' },
  { id: 'card', label: 'Card at desk', icon: '💳' },
  { id: 'upi', label: 'UPI at desk', icon: '📱' },
]

export default function ManualCollectModal({ payment, payableItems, onClose, onConfirm, busy }) {
  const [method, setMethod] = useState('cash')
  const [note, setNote] = useState('')

  const isBatch = Array.isArray(payableItems) && payableItems.length > 0
  const amount = isBatch
    ? payableItems.reduce((s, i) => s + Number(i.amount || 0), 0)
    : Number(payment?.amount || 0)
  const patientName = isBatch
    ? payableItems[0]?.patient_name
    : payment?.patient_name

  async function submit(e) {
    e.preventDefault()
    let payload = { method, note: note.trim() || undefined }
    if (isBatch) {
      payload.items = payableItems.map((item) =>
        item.type === 'appointment' || item.appointment_id
          ? { appointment_id: item.appointment_id }
          : { pharmacy_order_id: item.pharmacy_order_id },
      )
    } else if (payment?.appointment_id) {
      payload.appointment_id = payment.appointment_id
    } else if (payment?.pharmacy_order_id) {
      payload.pharmacy_order_id = payment.pharmacy_order_id
    }
    await onConfirm(payload)
  }

  return (
    <div className="cp-modal-backdrop" role="presentation" onClick={onClose}>
      <form
        className="cp-modal cp-manual-collect-modal"
        role="dialog"
        aria-labelledby="manual-collect-title"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
      >
        <h2 id="manual-collect-title" className="text-lg font-semibold">
          Mark payment received
        </h2>
        <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
          {patientName} · <strong>{formatINR(amount)}</strong>
          {isBatch ? ` · ${payableItems.length} bills` : ''}
        </p>
        <p className="mt-2 text-xs rounded-lg px-3 py-2" style={{ background: 'var(--cp-bg-soft)', color: 'var(--cp-muted)' }}>
          Your name and role will be saved as the staff member who received this payment.
        </p>

        <div className="mt-4">
          <p className="text-sm font-medium mb-2">Payment method at desk</p>
          <div className="grid gap-2 sm:grid-cols-3">
            {DESK_METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setMethod(m.id)}
                className={`cp-payments-method ${method === m.id ? 'is-selected' : ''}`}
              >
                <span className="cp-icon-tile"><Icon name={m.icon} /></span>
                <span className="text-sm font-medium">{m.label}</span>
              </button>
            ))}
          </div>
        </div>

        <label className="mt-4 block text-sm">
          <span style={{ color: 'var(--cp-muted)' }}>Note (optional)</span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="field field-input mt-1 w-full"
            placeholder="e.g. Counter 2 · receipt handed"
          />
        </label>

        <div className="mt-5 flex flex-wrap justify-end gap-2">
          <button type="button" className="cp-btn" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" className="cp-btn cp-btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Confirm payment received'}
          </button>
        </div>
      </form>
    </div>
  )
}

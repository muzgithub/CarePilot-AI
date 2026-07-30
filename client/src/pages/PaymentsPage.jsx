import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { fetchPatients, fetchPayableItems, fetchPayments, simulatePayment } from '../api/client'
import { useAuth } from '../context/AuthContext'

const METHODS = [
  { id: 'upi', label: 'UPI', hint: 'Instant UPI simulation' },
  { id: 'card', label: 'Card', hint: 'Masked card simulation' },
  { id: 'cash', label: 'Cash', hint: 'Cash desk receipt' },
]

const STATUS_FILTERS = [
  { id: '', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'paid', label: 'Completed' },
  { id: 'failed', label: 'Failed' },
]

export default function PaymentsPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const isStaff = ['admin', 'navigator', 'doctor'].includes(user?.role)

  const [payable, setPayable] = useState([])
  const [history, setHistory] = useState([])
  const [summary, setSummary] = useState(null)
  const [patients, setPatients] = useState([])
  const [selectedKey, setSelectedKey] = useState('')
  const [method, setMethod] = useState('upi')
  const [upiId, setUpiId] = useState('patient@upi')
  const [cardLast4, setCardLast4] = useState('4242')
  const [statusFilter, setStatusFilter] = useState('')
  const [patientId, setPatientId] = useState('')
  const [prescriptionId, setPrescriptionId] = useState('')
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [filtersReady, setFiltersReady] = useState(false)

  const pendingHistory = useMemo(
    () => history.filter((p) => p.status === 'pending'),
    [history],
  )

  useEffect(() => {
    if (!user) return
    if (isStaff) {
      setStatusFilter((prev) => (prev === '' ? 'pending' : prev))
    }
    setFiltersReady(true)
  }, [user, isStaff])

  async function load() {
    setLoading(true)
    setError('')
    try {
      const paymentParams = {
        page: 1,
        perPage: isStaff ? 40 : 12,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(patientId ? { patientId: String(patientId) } : {}),
        ...(prescriptionId ? { prescriptionId: String(prescriptionId) } : {}),
      }
      const requests = [fetchPayableItems(), fetchPayments(paymentParams)]
      if (isStaff) {
        requests.push(fetchPatients({ page: 1, perPage: 50 }))
      }
      const [payRes, histRes, patientsRes] = await Promise.all(requests)
      const items = payRes?.data?.items || []
      setPayable(items)
      setHistory(histRes?.data?.items || [])
      setSummary(histRes?.data?.summary || null)
      if (patientsRes) {
        setPatients(patientsRes?.data?.items || patientsRes?.data?.patients || [])
      }
      if (items.length && !selectedKey) {
        setSelectedKey(itemKey(items[0]))
      }
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load payments')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!filtersReady) return
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtersReady, statusFilter, patientId, prescriptionId])

  const selected = payable.find((item) => itemKey(item) === selectedKey) || null

  async function handlePay(e) {
    e.preventDefault()
    if (!selected) {
      setError('Select a payable item')
      return
    }
    setPaying(true)
    setError('')
    setMessage('')
    try {
      const payload = {
        method,
        ...(selected.type === 'appointment'
          ? { appointment_id: selected.appointment_id }
          : { pharmacy_order_id: selected.pharmacy_order_id }),
      }
      if (method === 'upi') payload.upi_id = upiId
      if (method === 'card') payload.card_last4 = cardLast4

      const res = await simulatePayment(payload)
      const payment = res?.data?.payment
      if (payment?.status === 'paid') {
        navigate(`/app/payments/${payment.id}/success`)
        return
      }
      setMessage(res?.message || 'Payment was not successful')
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Payment failed')
    } finally {
      setPaying(false)
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Payments</h1>
        <p className="mt-2 text-slate-400">
          {isStaff
            ? 'Track pending and completed payments by patient and prescription.'
            : 'Pay outstanding visit or medicine bills — simulated checkout only.'}
        </p>
      </div>

      {!loading && pendingHistory.length > 0 && user?.role === 'patient' && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          You have {pendingHistory.length} payment
          {pendingHistory.length === 1 ? '' : 's'} pending. Complete checkout below.
        </div>
      )}

      {isStaff && summary && (
        <div className="grid gap-3 sm:grid-cols-3">
          <SummaryCard
            label="Pending"
            value={summary.pending}
            sub={`₹${Number(summary.pending_amount || 0).toFixed(2)}`}
            tone="amber"
          />
          <SummaryCard
            label="Completed"
            value={summary.paid}
            sub={`₹${Number(summary.paid_amount || 0).toFixed(2)}`}
            tone="teal"
          />
          <SummaryCard label="Failed" value={summary.failed} sub="Needs retry" tone="slate" />
        </div>
      )}

      {loading ? (
        <p className="text-slate-400">Loading...</p>
      ) : (
        <>
          {!isStaff && (
            <form
              onSubmit={handlePay}
              className="space-y-5 rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
            >
              <h2 className="text-sm font-medium text-slate-300">Pay now</h2>

              {payable.length === 0 ? (
                <p className="text-sm text-slate-500">
                  Nothing outstanding. Book an appointment or place a pharmacy order first.
                </p>
              ) : (
                <div className="space-y-2">
                  {payable.map((item) => {
                    const key = itemKey(item)
                    return (
                      <label
                        key={key}
                        className={`flex cursor-pointer items-start gap-3 rounded-xl border px-4 py-3 ${
                          selectedKey === key
                            ? 'border-teal-500/50 bg-teal-500/5'
                            : 'border-slate-800 bg-slate-950/40'
                        }`}
                      >
                        <input
                          type="radio"
                          name="payable"
                          checked={selectedKey === key}
                          onChange={() => setSelectedKey(key)}
                          className="mt-1"
                        />
                        <div className="flex-1">
                          <p className="font-mono text-sm text-teal-300">{item.label}</p>
                          <p className="text-sm text-slate-400">{item.description}</p>
                          <p className="text-xs text-slate-500">
                            {item.patient_code} · {item.patient_name}
                          </p>
                        </div>
                        <p className="text-sm font-medium">₹{Number(item.amount).toFixed(2)}</p>
                      </label>
                    )
                  })}
                </div>
              )}

              <div>
                <p className="mb-2 text-sm text-slate-300">Payment method</p>
                <div className="grid gap-3 sm:grid-cols-3">
                  {METHODS.map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setMethod(m.id)}
                      className={`rounded-xl border px-4 py-3 text-left ${
                        method === m.id
                          ? 'border-teal-500/50 bg-teal-500/10'
                          : 'border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <p className="font-medium text-slate-100">{m.label}</p>
                      <p className="mt-1 text-xs text-slate-500">{m.hint}</p>
                    </button>
                  ))}
                </div>
              </div>

              {method === 'upi' && (
                <label className="block text-sm">
                  <span className="text-slate-300">UPI ID</span>
                  <input
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                    placeholder="name@upi"
                  />
                </label>
              )}

              {method === 'card' && (
                <label className="block text-sm">
                  <span className="text-slate-300">Card last 4 digits</span>
                  <input
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                    placeholder="4242"
                    maxLength={4}
                  />
                </label>
              )}

              {method === 'cash' && (
                <p className="text-sm text-slate-400">
                  Cash will generate a simulated desk receipt reference.
                </p>
              )}

              {error && <p className="text-sm text-red-400">{error}</p>}
              {message && <p className="text-sm text-amber-200">{message}</p>}

              <button
                type="submit"
                disabled={paying || !selected}
                className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
              >
                {paying
                  ? 'Processing…'
                  : selected
                    ? `Pay ₹${Number(selected.amount).toFixed(2)}`
                    : 'Pay'}
              </button>
            </form>
          )}

          {isStaff && (
            <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
              <div className="flex flex-wrap items-end justify-between gap-3">
                <h2 className="text-sm font-medium text-slate-300">Payment board</h2>
                <div className="flex flex-wrap gap-2">
                  {STATUS_FILTERS.map((f) => (
                    <button
                      key={f.id || 'all'}
                      type="button"
                      onClick={() => setStatusFilter(f.id)}
                      className={`rounded-lg border px-3 py-1.5 text-xs ${
                        statusFilter === f.id
                          ? 'border-teal-500/50 bg-teal-500/10 text-teal-200'
                          : 'border-slate-700 text-slate-400 hover:border-slate-500'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <label className="block text-sm">
                  <span className="text-slate-400">Patient</span>
                  <select
                    value={patientId}
                    onChange={(e) => setPatientId(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                  >
                    <option value="">All patients</option>
                    {patients.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.full_name} ({p.patient_code})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block text-sm">
                  <span className="text-slate-400">Prescription ID</span>
                  <input
                    value={prescriptionId}
                    onChange={(e) => setPrescriptionId(e.target.value.replace(/\D/g, ''))}
                    className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
                    placeholder="Filter by prescription id"
                  />
                </label>
              </div>

              {error && <p className="text-sm text-red-400">{error}</p>}

              {history.length === 0 ? (
                <p className="text-sm text-slate-500">No payments match these filters.</p>
              ) : (
                <div className="space-y-2">
                  {history.map((p) => (
                    <PaymentRow key={p.id} payment={p} />
                  ))}
                </div>
              )}
            </section>
          )}

          {!isStaff && (
            <section className="space-y-3">
              <h2 className="text-sm font-medium text-slate-300">Recent payments</h2>
              {history.length === 0 && <p className="text-sm text-slate-500">No payments yet.</p>}
              {history.map((p) => (
                <PaymentRow key={p.id} payment={p} />
              ))}
            </section>
          )}
        </>
      )}
    </main>
  )
}

function PaymentRow({ payment: p }) {
  const statusClass =
    p.status === 'pending'
      ? 'text-amber-300'
      : p.status === 'paid'
        ? 'text-teal-300'
        : 'text-rose-300'

  return (
    <Link
      to={p.status === 'paid' ? `/app/payments/${p.id}/success` : `/app/payments`}
      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/50 px-4 py-3 hover:border-teal-500/40"
    >
      <div>
        <p className="font-mono text-sm text-teal-300">{p.payment_number || `PAY#${p.id}`}</p>
        <p className="text-xs text-slate-500">
          <span className={statusClass}>{p.status === 'paid' ? 'completed' : p.status}</span>
          {' · '}
          {p.method}
          {p.patient_name ? ` · ${p.patient_name}` : ''}
          {p.patient_code ? ` (${p.patient_code})` : ''}
          {p.appointment_number ? ` · ${p.appointment_number}` : ''}
          {p.pharmacy_order_number ? ` · ${p.pharmacy_order_number}` : ''}
          {p.prescription_number ? ` · Rx ${p.prescription_number}` : ''}
        </p>
        {p.notes ? <p className="mt-1 text-xs text-slate-500">{p.notes}</p> : null}
      </div>
      <p className="text-sm">₹{Number(p.amount).toFixed(2)}</p>
    </Link>
  )
}

function SummaryCard({ label, value, sub, tone }) {
  const tones = {
    amber: 'border-amber-500/30 bg-amber-500/5',
    teal: 'border-teal-500/30 bg-teal-500/5',
    slate: 'border-slate-700 bg-slate-900/50',
  }
  return (
    <div className={`rounded-xl border px-4 py-3 ${tones[tone] || tones.slate}`}>
      <p className="text-xs uppercase tracking-wide text-slate-500">{label}</p>
      <p className="mt-1 text-2xl font-semibold text-slate-100">{value ?? 0}</p>
      <p className="text-xs text-slate-400">{sub}</p>
    </div>
  )
}

function itemKey(item) {
  return `${item.type}-${item.appointment_id || item.pharmacy_order_id}`
}

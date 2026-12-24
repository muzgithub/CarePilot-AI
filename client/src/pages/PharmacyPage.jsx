import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  adjustPharmacyStock,
  approveStockRequest,
  cancelPharmacyOrder,
  cancelStockRequest,
  createPharmacyMedicine,
  createPharmacyOrder,
  createStockRequest,
  dispensePharmacyPrescription,
  fetchPatients,
  fetchPharmacyDispenseStatus,
  fetchPharmacyMedicines,
  fetchPharmacyOrderable,
  fetchPharmacyOrders,
  fetchPharmacyStock,
  fetchPrescription,
  fetchPrescriptions,
  fetchStockRequests,
  fulfillPharmacyOrder,
  rejectStockRequest,
} from '../api/client'
import GlassLoader from '../components/GlassLoader'
import { useAuth } from '../context/AuthContext'

const MANAGE_INV = ['admin', 'navigator']
const FULFILL = ['admin', 'navigator', 'doctor', 'medical']
const REVIEW_STOCK = ['admin', 'navigator']

function money(n) {
  return `₹${Number(n || 0).toFixed(2)}`
}

function dispenseBadge(status, label) {
  if (status === 'given') {
    return (
      <span className="rounded bg-emerald-500/20 px-2 py-0.5 text-xs font-medium text-emerald-300">
        {label || 'Prescription given'}
      </span>
    )
  }
  if (status === 'partial') {
    return (
      <span className="rounded bg-amber-500/20 px-2 py-0.5 text-xs font-medium text-amber-300">
        {label || 'Partially given'}
      </span>
    )
  }
  return (
    <span className="rounded bg-slate-700 px-2 py-0.5 text-xs font-medium text-slate-300">
      {label || 'Not given'}
    </span>
  )
}

/** Patient: order only from issued prescriptions. Medical: simple desk. Staff: full pharmacy. */
export default function PharmacyPage() {
  const { user } = useAuth()
  if (user?.role === 'patient') {
    return <PatientMedicineOrders />
  }
  if (user?.role === 'medical') {
    return <MedicalDesk />
  }
  return <StaffPharmacy />
}

function statusLabel(status) {
  if (status === 'given') return 'Given'
  if (status === 'partial') return 'Part given'
  return 'Not given'
}

function statusClass(status) {
  if (status === 'given') return 'bg-emerald-500/15 text-emerald-300'
  if (status === 'partial') return 'bg-amber-500/15 text-amber-300'
  return 'bg-slate-700/80 text-slate-300'
}

/** Match prescription lines to pharmacy stock by id or name */
function linkRxItemsToStock(rx, stockList) {
  if (!rx) return null
  const list = stockList || []
  const items = (rx.items || []).map((item) => {
    if (item.medicine_id) return item
    const name = String(item.medicine_name || '').trim().toLowerCase()
    if (!name) return item
    const exact = list.find((m) => String(m.name || '').trim().toLowerCase() === name)
    if (exact) return { ...item, medicine_id: exact.id }
    const partial = list.find((m) => {
      const n = String(m.name || '').trim().toLowerCase()
      return n.startsWith(name) || n.includes(name) || name.includes(n)
    })
    if (partial) return { ...item, medicine_id: partial.id }
    return item
  })
  return { ...rx, items }
}

/** Simple medical-only desk: give medicines + request stock */
function MedicalDesk() {
  const [tab, setTab] = useState('list') // list | give | stock
  const [view, setView] = useState('patient') // patient | prescription
  const [filter, setFilter] = useState('not_given') // '' | not_given | given | partial
  const [board, setBoard] = useState(null)
  const [boardReady, setBoardReady] = useState(false)
  const [medicines, setMedicines] = useState([])
  const [requests, setRequests] = useState([])
  const [stockReady, setStockReady] = useState(false)
  const [selectedId, setSelectedId] = useState('')
  const [selectedRx, setSelectedRx] = useState(null)
  const [qty, setQty] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [reqMode, setReqMode] = useState('restock') // restock | new
  const [reqForm, setReqForm] = useState({
    medicine_id: '',
    medicine_name: '',
    strength: '',
    form: 'Tablet',
    quantity: '',
    unit_price: '',
    notes: '',
  })

  async function loadBoard(nextFilter = filter) {
    try {
      const res = await fetchPharmacyDispenseStatus({
        dispenseStatus: nextFilter || undefined,
      })
      setBoard(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not load list')
    } finally {
      setBoardReady(true)
    }
  }

  async function loadStock() {
    try {
      const [medRes, reqRes] = await Promise.all([
        fetchPharmacyMedicines({ page: 1, perPage: 50 }),
        fetchStockRequests({ page: 1, perPage: 20 }),
      ])
      setMedicines(medRes?.data?.items || [])
      setRequests(reqRes?.data?.items || [])
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not load stock')
    } finally {
      setStockReady(true)
    }
  }

  useEffect(() => {
    loadBoard(filter)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (tab === 'stock') loadStock()
    if (tab === 'list') loadBoard(filter)
    if (tab === 'give') {
      loadBoard('')
      loadStock()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  useEffect(() => {
    const id = String(selectedId || '').trim()
    if (!id) {
      setSelectedRx(null)
      setQty({})
      return
    }
    let active = true
    fetchPrescription(id)
      .then((res) => {
        if (!active) return
        const rx = res?.data?.prescription || res?.data
        const stockList = medicines.length ? medicines : null
        // If medicines not loaded yet, still set rx; second effect will rematch
        const linked = linkRxItemsToStock(rx, stockList)
        setSelectedRx(linked)
        const next = {}
        ;(linked?.items || []).forEach((item) => {
          if (item.medicine_id) next[item.medicine_id] = String(item.quantity || 1)
        })
        setQty(next)
      })
      .catch(() => {
        if (active) setSelectedRx(null)
      })
    return () => {
      active = false
    }
  }, [selectedId, medicines])

  function openGive(prescriptionId) {
    setSelectedId(String(prescriptionId))
    setError('')
    setMessage('')
    setTab('give')
  }

  async function handleRequestStock(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const payload =
        reqMode === 'restock'
          ? {
              medicine_id: String(reqForm.medicine_id),
              quantity: Number(reqForm.quantity),
              notes: reqForm.notes || undefined,
            }
          : {
              medicine_name: reqForm.medicine_name.trim(),
              strength: reqForm.strength.trim() || undefined,
              form: reqForm.form,
              quantity: Number(reqForm.quantity),
              unit_price: reqForm.unit_price !== '' ? Number(reqForm.unit_price) : undefined,
              notes: reqForm.notes || undefined,
            }
      const res = await createStockRequest(payload)
      setMessage(
        `Request ${res?.data?.request?.request_number || ''} sent to admin - they will buy and add stock`,
      )
      setReqForm({
        medicine_id: '',
        medicine_name: '',
        strength: '',
        form: 'Tablet',
        quantity: '',
        unit_price: '',
        notes: '',
      })
      await loadStock()
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not send request')
    } finally {
      setBusy(false)
    }
  }

  async function handleGive(e) {
    e.preventDefault()
    if (!selectedId) {
      setError('Choose a prescription')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const items = Object.entries(qty)
        .map(([medicine_id, quantity]) => ({
          medicine_id: String(medicine_id),
          quantity: Number(quantity),
        }))
        .filter((x) => x.medicine_id && x.quantity > 0)
      const res = await dispensePharmacyPrescription({
        prescription_id: String(selectedId),
        items: items.length ? items : undefined,
      })
      setMessage(`Given to ${res?.data?.patient_name || 'patient'}`)
      setSelectedId('')
      setSelectedRx(null)
      setFilter('')
      setTab('list')
      await loadBoard('')
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not give medicines')
    } finally {
      setBusy(false)
    }
  }

  const waitingCount = board?.counts?.not_given ?? 0
  const givenCount = board?.counts?.given ?? 0
  const list =
    view === 'patient' ? board?.by_patient || [] : board?.by_prescription || []

  function requestStatusClass(status) {
    if (status === 'approved') return { color: 'var(--cp-accent)' }
    if (status === 'rejected') return { color: 'var(--cp-danger)' }
    if (status === 'pending') return { color: 'var(--cp-warn-text)' }
    return { color: 'var(--cp-muted)' }
  }

  const panel = {
    border: '1px solid var(--cp-border)',
    background: 'var(--cp-bg-elevated)',
    color: 'var(--cp-text)',
  }
  const softPanel = {
    border: '1px solid var(--cp-border)',
    background: 'var(--cp-bg-soft)',
    color: 'var(--cp-text)',
  }
  const field = {
    border: '1px solid var(--cp-border-strong)',
    background: 'var(--cp-bg)',
    color: 'var(--cp-text)',
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-8 space-y-6" style={{ color: 'var(--cp-text)' }}>
      <div className="cp-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: 'var(--cp-text)' }}>
              Pharmacy
            </h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
              Dispense prescriptions, track stock levels, and request restocks from admin
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {[
              { id: 'list', label: `Dispense queue (${waitingCount})` },
              { id: 'give', label: 'Give medicines' },
              { id: 'stock', label: 'Inventory & stock' },
            ].map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`cp-btn ${tab === t.id ? 'cp-btn-primary' : ''}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <p
          className="rounded-xl px-3 py-2 text-sm"
          style={{ background: 'var(--cp-warn-bg)', color: 'var(--cp-danger)' }}
        >
          {error}
        </p>
      )}
      {message && (
        <p
          className="rounded-xl px-3 py-2 text-sm"
          style={{ background: 'var(--cp-accent-soft)', color: 'var(--cp-accent)' }}
        >
          {message}
        </p>
      )}

      {tab === 'list' && (
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setView('patient')}
              className="rounded-lg px-3 py-2 text-sm"
              style={
                view === 'patient'
                  ? { background: 'var(--cp-accent)', color: 'var(--cp-accent-ink)' }
                  : { border: '1px solid var(--cp-border-strong)' }
              }
            >
              By patient
            </button>
            <button
              type="button"
              onClick={() => setView('prescription')}
              className="rounded-lg px-3 py-2 text-sm"
              style={
                view === 'prescription'
                  ? { background: 'var(--cp-accent)', color: 'var(--cp-accent-ink)' }
                  : { border: '1px solid var(--cp-border-strong)' }
              }
            >
              By prescription
            </button>
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { id: 'not_given', label: `Need to give (${waitingCount})` },
              { id: 'given', label: `Given (${givenCount})` },
              { id: '', label: 'All' },
            ].map((f) => (
              <button
                key={f.id || 'all'}
                type="button"
                onClick={() => {
                  setFilter(f.id)
                  loadBoard(f.id)
                }}
                className="rounded-full px-3 py-1.5 text-xs"
                style={
                  filter === f.id
                    ? {
                        background: 'var(--cp-accent-soft)',
                        color: 'var(--cp-accent)',
                        boxShadow: 'inset 0 0 0 1px var(--cp-accent)',
                      }
                    : { border: '1px solid var(--cp-border)', color: 'var(--cp-muted)' }
                }
              >
                {f.label}
              </button>
            ))}
          </div>

          {!boardReady && <GlassLoader variant="list" label="Loading dispense queue…" />}

          {boardReady && list.length === 0 && (
            <p
              className="rounded-2xl border border-dashed px-4 py-10 text-center text-sm"
              style={{ borderColor: 'var(--cp-border)', color: 'var(--cp-faint)' }}
            >
              Nothing here right now.
            </p>
          )}

          {view === 'patient' &&
            list.map((p) => (
              <article key={p.patient_id} className="rounded-2xl p-4 space-y-3" style={panel}>
                <div>
                  <p className="text-lg font-medium">{p.patient_name}</p>
                  <p className="text-xs" style={{ color: 'var(--cp-faint)' }}>
                    {p.patient_code}
                  </p>
                </div>
                {p.prescriptions.map((rx) => (
                  <div
                    key={rx.prescription_id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl px-3 py-3"
                    style={softPanel}
                  >
                    <div>
                      <p className="text-sm" style={{ color: 'var(--cp-accent)' }}>
                        {rx.prescription_number}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                        {(rx.items || []).map((i) => i.medicine_name).join(', ') || 'No medicines'}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs ${statusClass(rx.dispense_status)}`}
                      >
                        {statusLabel(rx.dispense_status)}
                      </span>
                      {rx.dispense_status !== 'given' && (
                        <button
                          type="button"
                          onClick={() => openGive(rx.prescription_id)}
                          className="rounded-lg px-3 py-1.5 text-xs font-medium"
                          style={{ background: 'var(--cp-accent)', color: 'var(--cp-accent-ink)' }}
                        >
                          Give
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </article>
            ))}

          {view === 'prescription' &&
            list.map((rx) => (
              <article
                key={rx.prescription_id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-4"
                style={panel}
              >
                <div>
                  <p className="font-medium">{rx.patient_name}</p>
                  <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
                    {rx.prescription_number}
                  </p>
                  <p className="mt-1 text-xs" style={{ color: 'var(--cp-faint)' }}>
                    {(rx.items || [])
                      .map((i) => `${i.medicine_name} (${i.given_qty}/${i.prescribed_qty})`)
                      .join(' · ')}
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-1 text-xs ${statusClass(rx.dispense_status)}`}
                  >
                    {statusLabel(rx.dispense_status)}
                  </span>
                  {rx.dispense_status !== 'given' && (
                    <button
                      type="button"
                      onClick={() => openGive(rx.prescription_id)}
                      className="rounded-lg px-3 py-1.5 text-xs font-medium"
                      style={{ background: 'var(--cp-accent)', color: 'var(--cp-accent-ink)' }}
                    >
                      Give
                    </button>
                  )}
                </div>
              </article>
            ))}
        </section>
      )}

      {tab === 'give' && (
        <form onSubmit={handleGive} className="space-y-4 rounded-2xl p-5" style={panel}>
          <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
            Choose a prescription and confirm quantity
          </p>
          <select
            required
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
            className="w-full rounded-xl px-3 py-3 text-sm"
            style={field}
          >
            <option value="">Select patient prescription...</option>
            {(board?.by_prescription || []).map((rx) => (
              <option key={rx.prescription_id} value={rx.prescription_id}>
                {rx.patient_name} - {rx.prescription_number} ({statusLabel(rx.dispense_status)})
              </option>
            ))}
          </select>

          {selectedRx?.items?.length > 0 && (
            <div className="space-y-2">
              {selectedRx.items.map((item) =>
                item.medicine_id ? (
                  <label
                    key={item.id || item.medicine_id}
                    className="flex items-center justify-between gap-3 rounded-xl px-3 py-3"
                    style={softPanel}
                  >
                    <span className="text-sm">
                      {item.medicine_name}
                      <span className="ml-2 text-xs" style={{ color: 'var(--cp-faint)' }}>
                        in stock
                      </span>
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={qty[item.medicine_id] ?? item.quantity ?? 1}
                      onChange={(e) =>
                        setQty((q) => ({ ...q, [item.medicine_id]: e.target.value }))
                      }
                      className="w-20 rounded-lg px-2 py-2 text-center text-sm"
                      style={field}
                    />
                  </label>
                ) : (
                  <p
                    key={item.id}
                    className="rounded-xl px-3 py-3 text-sm"
                    style={{
                      background: 'var(--cp-warn-bg)',
                      border: '1px solid var(--cp-warn-border)',
                      color: 'var(--cp-warn-text)',
                    }}
                  >
                    {item.medicine_name} is not in stock list - ask admin to add it
                  </p>
                ),
              )}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !selectedId}
            className="w-full rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
            style={{ background: 'var(--cp-accent)', color: 'var(--cp-accent-ink)' }}
          >
            {busy ? 'Saving...' : 'Give medicines'}
          </button>
        </form>
      )}

      {tab === 'stock' && (
        <section className="space-y-4">
          <form onSubmit={handleRequestStock} className="space-y-3 rounded-2xl p-4" style={panel}>
            <p className="text-sm font-medium">Ask admin to buy stock</p>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setReqMode('restock')}
                className="flex-1 rounded-lg py-2 text-sm"
                style={
                  reqMode === 'restock'
                    ? { background: 'var(--cp-accent)', color: 'var(--cp-accent-ink)' }
                    : { border: '1px solid var(--cp-border-strong)' }
                }
              >
                Restock existing
              </button>
              <button
                type="button"
                onClick={() => setReqMode('new')}
                className="flex-1 rounded-lg py-2 text-sm"
                style={
                  reqMode === 'new'
                    ? { background: 'var(--cp-accent)', color: 'var(--cp-accent-ink)' }
                    : { border: '1px solid var(--cp-border-strong)' }
                }
              >
                New medicine
              </button>
            </div>

            {reqMode === 'restock' ? (
              <select
                required
                value={reqForm.medicine_id}
                onChange={(e) => setReqForm((f) => ({ ...f, medicine_id: e.target.value }))}
                className="w-full rounded-xl px-3 py-3 text-sm"
                style={field}
              >
                <option value="">Select medicine...</option>
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} (left {m.stock_qty})
                  </option>
                ))}
              </select>
            ) : (
              <>
                <input
                  required
                  value={reqForm.medicine_name}
                  onChange={(e) => setReqForm((f) => ({ ...f, medicine_name: e.target.value }))}
                  placeholder="Medicine name"
                  className="w-full rounded-xl px-3 py-3 text-sm"
                  style={field}
                />
                <div className="grid grid-cols-2 gap-2">
                  <input
                    value={reqForm.strength}
                    onChange={(e) => setReqForm((f) => ({ ...f, strength: e.target.value }))}
                    placeholder="Strength"
                    className="rounded-xl px-3 py-3 text-sm"
                    style={field}
                  />
                  <select
                    value={reqForm.form}
                    onChange={(e) => setReqForm((f) => ({ ...f, form: e.target.value }))}
                    className="rounded-xl px-3 py-3 text-sm"
                    style={field}
                  >
                    <option>Tablet</option>
                    <option>Capsule</option>
                    <option>Syrup</option>
                    <option>Injection</option>
                    <option>Cream</option>
                    <option>Other</option>
                  </select>
                </div>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={reqForm.unit_price}
                  onChange={(e) => setReqForm((f) => ({ ...f, unit_price: e.target.value }))}
                  placeholder="Suggested price (optional)"
                  className="w-full rounded-xl px-3 py-3 text-sm"
                  style={field}
                />
              </>
            )}

            <input
              required
              type="number"
              min={1}
              value={reqForm.quantity}
              onChange={(e) => setReqForm((f) => ({ ...f, quantity: e.target.value }))}
              placeholder="Quantity needed"
              className="w-full rounded-xl px-3 py-3 text-sm"
              style={field}
            />
            <input
              value={reqForm.notes}
              onChange={(e) => setReqForm((f) => ({ ...f, notes: e.target.value }))}
              placeholder="Note for admin (optional)"
              className="w-full rounded-xl px-3 py-3 text-sm"
              style={field}
            />
            <button
              type="submit"
              disabled={busy}
              className="w-full rounded-xl py-3 text-sm font-semibold disabled:opacity-50"
              style={{ background: 'var(--cp-accent)', color: 'var(--cp-accent-ink)' }}
            >
              {busy ? 'Sending...' : 'Send request to admin'}
            </button>
          </form>

          <div className="space-y-2">
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
              My requests
            </p>
            {!stockReady && <GlassLoader variant="list" label="Loading stock requests…" />}
            {stockReady && requests.length === 0 && (
              <p className="text-sm" style={{ color: 'var(--cp-faint)' }}>
                No requests yet.
              </p>
            )}
            {requests.map((r) => (
              <div key={r.id} className="rounded-2xl px-4 py-3" style={panel}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-sm">{r.medicine_name}</p>
                    <p className="text-xs" style={{ color: 'var(--cp-faint)' }}>
                      Qty {r.quantity} · {r.request_number}
                    </p>
                  </div>
                  <span className="text-xs font-medium capitalize" style={requestStatusClass(r.status)}>
                    {r.status}
                  </span>
                </div>
                {r.status === 'pending' && (
                  <button
                    type="button"
                    className="mt-2 text-xs hover:underline"
                    style={{ color: 'var(--cp-danger)' }}
                    onClick={async () => {
                      await cancelStockRequest(r.id)
                      await loadStock()
                    }}
                  >
                    Cancel request
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
              Current store (quick +10)
            </p>
            {medicines.map((m) => (
              <div
                key={m.id}
                className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3"
                style={panel}
              >
                <div>
                  <p className="text-sm font-medium">{m.name}</p>
                  <p className="text-xs" style={{ color: 'var(--cp-faint)' }}>
                    Left: {m.stock_qty}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await adjustPharmacyStock(m.id, { delta: 10 })
                      await loadStock()
                    } catch (err) {
                      setError(err?.response?.data?.message || err.message)
                    }
                  }}
                  className="rounded-lg px-3 py-2 text-sm"
                  style={{ border: '1px solid var(--cp-border-strong)', color: 'var(--cp-accent)' }}
                >
                  +10
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  )
}

function PatientMedicineOrders() {
  const [params] = useSearchParams()
  const [prescriptions, setPrescriptions] = useState([])
  const [selectedId, setSelectedId] = useState(params.get('prescription_id') || '')
  const [qtyByMed, setQtyByMed] = useState({})
  const [orders, setOrders] = useState([])
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)

  const selected = useMemo(
    () => prescriptions.find((p) => String(p.id) === String(selectedId)) || null,
    [prescriptions, selectedId],
  )

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [orderable, ordersRes] = await Promise.all([
        fetchPharmacyOrderable(),
        fetchPharmacyOrders({ page: 1, perPage: 10 }),
      ])
      const list = orderable?.data?.prescriptions || []
      setPrescriptions(list)
      setOrders(ordersRes?.data?.items || [])
      if (!selectedId && list.length) {
        setSelectedId(String(list[0].id))
      }
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function handleOrder(e) {
    e.preventDefault()
    if (!selected) {
      setError('Select a prescription first')
      return
    }
    const items = (selected.orderable_items || [])
      .map((line) => ({
        medicine_id: line.medicine_id,
        quantity: Number(qtyByMed[line.medicine_id] || 0),
      }))
      .filter((i) => i.quantity > 0)

    if (items.length === 0) {
      setError('Set quantity for at least one prescribed medicine')
      return
    }

    setBusy(true)
    setMessage('')
    setError('')
    try {
      const res = await createPharmacyOrder({
        prescription_id: selected.id,
        items,
      })
      setMessage(`Order ${res?.data?.order?.order_number} placed`)
      setQtyByMed({})
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Order failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleCancel(id, number) {
    if (!window.confirm(`Cancel order ${number}?`)) return
    setBusy(true)
    try {
      await cancelPharmacyOrder(id)
      setMessage('Order cancelled')
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Cancel failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">Medicine orders</h1>
        <p className="mt-1 text-sm text-slate-400">
          Order only medicines from your issued prescriptions.
        </p>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {message && <p className="text-sm text-teal-300">{message}</p>}
      {loading && <GlassLoader variant="list" label="Loading medicine orders…" />}

      {!loading && (
        <form onSubmit={handleOrder} className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
          <label className="block text-sm">
            <span className="text-slate-300">Prescription</span>
            <select
              value={selectedId}
              onChange={(e) => {
                setSelectedId(e.target.value)
                setQtyByMed({})
              }}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            >
              <option value="">Select issued prescription</option>
              {prescriptions.map((rx) => (
                <option key={rx.id} value={rx.id}>
                  {rx.prescription_number} · {rx.doctor_name}
                </option>
              ))}
            </select>
          </label>

          {prescriptions.length === 0 && (
            <p className="text-sm text-slate-500">
              No issued prescriptions yet.{' '}
              <Link to="/app/prescriptions" className="text-teal-400 hover:underline">
                View prescriptions
              </Link>
            </p>
          )}

          {selected && (
            <div className="space-y-3">
              {(selected.orderable_items || []).map((line) => (
                <div
                  key={line.prescription_item_id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-950/50 px-4 py-3"
                >
                  <div>
                    <p className="font-medium text-slate-100">{line.medicine_name}</p>
                    <p className="text-xs text-slate-500">
                      {line.dosage} · {line.frequency} · {line.duration}
                    </p>
                    <p className="text-xs text-slate-500">
                      {money(line.unit_price)} · stock {line.stock_qty}
                    </p>
                  </div>
                  <input
                    type="number"
                    min="0"
                    max={Math.max(line.stock_qty, 0)}
                    value={qtyByMed[line.medicine_id] ?? ''}
                    onChange={(e) =>
                      setQtyByMed((prev) => ({
                        ...prev,
                        [line.medicine_id]: e.target.value,
                      }))
                    }
                    placeholder="Qty"
                    className="w-24 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                    disabled={!line.in_stock}
                  />
                </div>
              ))}
              {(selected.orderable_items || []).length === 0 && (
                <p className="text-sm text-amber-300">
                  Prescribed medicines are not in pharmacy stock yet. Contact staff.
                </p>
              )}
              {(selected.unavailable_items || []).map((line) => (
                <p key={line.prescription_item_id} className="text-xs text-slate-500">
                  {line.medicine_name}: {line.reason}
                </p>
              ))}
            </div>
          )}

          <button
            type="submit"
            disabled={busy || !selected}
            className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-60"
          >
            {busy ? 'Placing...' : 'Place order'}
          </button>
        </form>
      )}

      <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5 space-y-3">
        <h2 className="text-sm font-medium text-slate-300">My orders</h2>
        {orders.length === 0 && <p className="text-sm text-slate-500">No orders yet.</p>}
        {orders.map((o) => (
          <div
            key={o.id}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 px-4 py-3"
          >
            <div>
              <p className="font-mono text-xs text-teal-300">{o.order_number}</p>
              <p className="text-sm text-slate-200">
                {money(o.total_amount)} · {o.status}
              </p>
            </div>
            {o.status === 'pending' && (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleCancel(o.id, o.order_number)}
                className="text-sm text-red-400 hover:underline"
              >
                Cancel
              </button>
            )}
          </div>
        ))}
      </section>
    </main>
  )
}

function StaffPharmacy() {
  const { user } = useAuth()
  const canManageInv = MANAGE_INV.includes(user?.role)
  const canFulfill = FULFILL.includes(user?.role)
  const canReviewStock = REVIEW_STOCK.includes(user?.role)

  const [tab, setTab] = useState(canReviewStock ? 'requests' : canFulfill ? 'status' : 'orders')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [medicines, setMedicines] = useState([])
  const [medPage, setMedPage] = useState(1)
  const [medPagination, setMedPagination] = useState(null)
  const [medQuery, setMedQuery] = useState('')
  const [stock, setStock] = useState(null)
  const [orders, setOrders] = useState([])
  const [orderPage, setOrderPage] = useState(1)
  const [orderPagination, setOrderPagination] = useState(null)
  const [patients, setPatients] = useState([])
  const [stockRequests, setStockRequests] = useState([])
  const [pendingRequestCount, setPendingRequestCount] = useState(0)
  const [newMed, setNewMed] = useState({
    name: '',
    strength: '',
    form: 'Tablet',
    unit_price: '',
    stock_qty: '0',
    reorder_level: '10',
  })
  const [orderForm, setOrderForm] = useState({
    patient_id: '',
    medicine_id: '',
    quantity: '1',
    notes: '',
  })
  const [cart, setCart] = useState([])
  const [busy, setBusy] = useState(false)
  const [issuedRx, setIssuedRx] = useState([])
  const [selectedRxDetail, setSelectedRxDetail] = useState(null)
  const [dispenseForm, setDispenseForm] = useState({
    prescription_id: '',
    notes: '',
  })
  const [dispenseQty, setDispenseQty] = useState({})
  const [statusBoard, setStatusBoard] = useState(null)
  const [statusView, setStatusView] = useState('patient') // patient | prescription
  const [statusFilter, setStatusFilter] = useState('')
  const [requestsReady, setRequestsReady] = useState(false)
  const [ordersReady, setOrdersReady] = useState(false)
  const [medicinesReady, setMedicinesReady] = useState(false)
  const [statusReady, setStatusReady] = useState(false)
  const [stockReady, setStockReady] = useState(false)

  async function loadMedicines(page = medPage, q = medQuery) {
    try {
      const res = await fetchPharmacyMedicines({ page, perPage: 10, q: q || undefined })
      setMedicines(res?.data?.items || [])
      setMedPagination(res?.data?.pagination || null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load inventory')
    } finally {
      setMedicinesReady(true)
    }
  }

  async function loadOrders(page = orderPage) {
    try {
      const res = await fetchPharmacyOrders({ page, perPage: 8 })
      setOrders(res?.data?.items || [])
      setOrderPagination(res?.data?.pagination || null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load orders')
    } finally {
      setOrdersReady(true)
    }
  }

  async function loadStatusBoard(nextFilter = statusFilter) {
    try {
      const res = await fetchPharmacyDispenseStatus({
        dispenseStatus: nextFilter || undefined,
      })
      setStatusBoard(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load prescription status')
    } finally {
      setStatusReady(true)
    }
  }

  async function loadStockRequests() {
    try {
      const res = await fetchStockRequests({ page: 1, perPage: 30, status: 'pending' })
      const allRes = await fetchStockRequests({ page: 1, perPage: 30 })
      setStockRequests(allRes?.data?.items || [])
      setPendingRequestCount(res?.data?.pending_count ?? (res?.data?.items || []).length)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load stock requests')
    } finally {
      setRequestsReady(true)
    }
  }

  async function loadStockView() {
    try {
      const res = await fetchPharmacyStock()
      setStock(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message)
    } finally {
      setStockReady(true)
    }
  }

  useEffect(() => {
    loadMedicines(1, '')
    loadOrders(1)
    fetchPatients({ page: 1, perPage: 50 }).then((res) => setPatients(res?.data?.items || []))
    if (canFulfill) {
      fetchPrescriptions({ page: 1, perPage: 50, status: 'issued' })
        .then((res) => setIssuedRx(res?.data?.items || []))
        .catch(() => setIssuedRx([]))
      loadStatusBoard('')
    }
    if (canReviewStock) loadStockRequests()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (tab === 'inventory') loadMedicines(medPage, medQuery)
    if (tab === 'stock') {
      loadStockView()
    }
    if (tab === 'orders') loadOrders(orderPage)
    if (tab === 'status' && canFulfill) loadStatusBoard(statusFilter)
    if (tab === 'requests' && canReviewStock) loadStockRequests()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, medPage, orderPage])

  const selectedRx = selectedRxDetail

  useEffect(() => {
    const id = String(dispenseForm.prescription_id || '').trim()
    if (!id) {
      setSelectedRxDetail(null)
      setDispenseQty({})
      return
    }
    let active = true
    fetchPrescription(id)
      .then((res) => {
        if (!active) return
        const rx = res?.data?.prescription || res?.data
        setSelectedRxDetail(rx || null)
        const next = {}
        ;(rx?.items || []).forEach((item) => {
          if (item.medicine_id) {
            next[item.medicine_id] = String(item.quantity || 1)
          }
        })
        setDispenseQty(next)
      })
      .catch(() => {
        if (active) setSelectedRxDetail(null)
      })
    return () => {
      active = false
    }
  }, [dispenseForm.prescription_id])

  function addToCart() {
    const medicineId = String(orderForm.medicine_id || '')
    const quantity = Number(orderForm.quantity)
    const med = medicines.find((m) => String(m.id) === medicineId)
    if (!med || quantity < 1) {
      setError('Select a medicine and quantity')
      return
    }
    setCart((prev) => {
      const existing = prev.find((c) => String(c.medicine_id) === medicineId)
      if (existing) {
        return prev.map((c) =>
          String(c.medicine_id) === medicineId ? { ...c, quantity: c.quantity + quantity } : c,
        )
      }
      return [...prev, { medicine_id: medicineId, name: med.name, unit_price: med.unit_price, quantity }]
    })
    setOrderForm((f) => ({ ...f, medicine_id: '', quantity: '1' }))
    setError('')
  }

  async function handleCreateOrder(e) {
    e.preventDefault()
    if (cart.length === 0) {
      setError('Add medicines to the cart')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await createPharmacyOrder({
        patient_id: String(orderForm.patient_id),
        items: cart.map((c) => ({ medicine_id: String(c.medicine_id), quantity: c.quantity })),
        notes: orderForm.notes || null,
      })
      setMessage(`Order ${res?.data?.order?.order_number} created`)
      setCart([])
      setTab('orders')
      await loadOrders(1)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Order failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleDispense(e) {
    e.preventDefault()
    if (!dispenseForm.prescription_id) {
      setError('Select an issued prescription')
      return
    }
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const items = Object.entries(dispenseQty)
        .map(([medicine_id, quantity]) => ({
          medicine_id: String(medicine_id),
          quantity: Number(quantity),
        }))
        .filter((x) => x.medicine_id && x.quantity > 0)
      const res = await dispensePharmacyPrescription({
        prescription_id: String(dispenseForm.prescription_id),
        notes: dispenseForm.notes || undefined,
        items: items.length ? items : undefined,
      })
      const order = res?.data?.order
      setMessage(
        `Dispensed ${order?.order_number || ''} to ${res?.data?.patient_name || 'patient'} - stock updated`,
      )
      setDispenseForm({ prescription_id: '', notes: '' })
      setTab('status')
      await loadOrders(1)
      await loadMedicines(medPage, medQuery)
      await loadStatusBoard(statusFilter)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Dispense failed')
    } finally {
      setBusy(false)
    }
  }

  const statusByRxId = useMemo(() => {
    const map = {}
    ;(statusBoard?.by_prescription || []).forEach((rx) => {
      map[rx.prescription_id] = rx
    })
    return map
  }, [statusBoard])

  const tabs = [
    ...(canReviewStock
      ? [{ id: 'requests', label: pendingRequestCount ? `Stock requests (${pendingRequestCount})` : 'Stock requests' }]
      : []),
    ...(canFulfill
      ? [
          { id: 'status', label: 'Prescription status' },
          { id: 'dispense', label: 'Give medicines' },
        ]
      : []),
    { id: 'orders', label: 'Orders' },
    ...(canManageInv
      ? [
          { id: 'inventory', label: 'Inventory' },
          { id: 'stock', label: 'Stock' },
        ]
      : []),
  ]

  return (
    <main className="mx-auto max-w-5xl px-6 py-8 space-y-6" style={{ color: 'var(--cp-text)' }}>
      <div className="cp-card p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold" style={{ color: 'var(--cp-text)' }}>
              Pharmacy
            </h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
              Manage medicine inventory, stock requests, and prescription orders.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setTab(t.id)}
                className={`cp-btn ${tab === t.id ? 'cp-btn-primary' : ''}`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && <p className="cp-alert cp-alert-error">{error}</p>}
      {message && (
        <p
          className="cp-alert text-sm"
          style={{
            borderColor: 'var(--cp-accent)',
            background: 'var(--cp-surface-2)',
            color: 'var(--cp-accent)',
          }}
        >
          {message}
        </p>
      )}

      {tab === 'requests' && canReviewStock && (
        <section className="space-y-3">
          <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
            Medical staff ask you to buy stock. Approve to add it to the store.
          </p>
          {!requestsReady && <GlassLoader variant="list" label="Loading stock requests…" />}
          {requestsReady && stockRequests.length === 0 && (
            <div className="cp-card p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
              No stock requests yet.
            </div>
          )}
          {requestsReady && stockRequests.map((r) => (
            <article
              key={r.id}
              className="cp-card p-4"
              style={
                r.status === 'pending'
                  ? { borderColor: 'var(--cp-warn-border)', background: 'var(--cp-warn-bg)' }
                  : undefined
              }
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-semibold" style={{ color: 'var(--cp-text)' }}>
                    {r.medicine_name}
                  </p>
                  <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                    {r.request_number} · {r.request_type === 'restock' ? 'Restock' : 'New medicine'} · qty{' '}
                    {r.quantity}
                    {r.unit_price != null ? ` · ₹${r.unit_price}` : ''}
                  </p>
                  <p className="mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
                    From {r.requested_by_name || 'medical'}
                    {r.notes ? ` - ${r.notes}` : ''}
                  </p>
                </div>
                <span className="cp-badge capitalize">{r.status}</span>
              </div>
              {r.status === 'pending' && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true)
                      setError('')
                      try {
                        const price = window.prompt(
                          'Confirm unit price (₹)',
                          String(r.unit_price ?? 0),
                        )
                        if (price === null) return
                        const qty = window.prompt('Confirm quantity to add', String(r.quantity))
                        if (qty === null) return
                        await approveStockRequest(r.id, {
                          unit_price: Number(price),
                          quantity: Number(qty),
                        })
                        setMessage(`Approved ${r.medicine_name} - stock updated`)
                        await loadStockRequests()
                        await loadMedicines(1, medQuery)
                      } catch (err) {
                        setError(err?.response?.data?.message || err.message)
                      } finally {
                        setBusy(false)
                      }
                    }}
                    className="rounded-lg bg-teal-500 px-3 py-1.5 text-xs font-medium text-slate-950"
                  >
                    Buy & add stock
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const reason = window.prompt('Reject reason (optional)', '') || ''
                      setBusy(true)
                      try {
                        await rejectStockRequest(r.id, { admin_notes: reason })
                        setMessage('Request rejected')
                        await loadStockRequests()
                      } catch (err) {
                        setError(err?.response?.data?.message || err.message)
                      } finally {
                        setBusy(false)
                      }
                    }}
                    className="rounded-lg border border-red-700/50 px-3 py-1.5 text-xs text-red-300"
                  >
                    Reject
                  </button>
                </div>
              )}
            </article>
          ))}
        </section>
      )}

      {tab === 'status' && canFulfill && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setStatusView('patient')}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                statusView === 'patient'
                  ? 'bg-teal-500 text-slate-950'
                  : 'border border-slate-700 text-slate-300'
              }`}
            >
              Patient-wise
            </button>
            <button
              type="button"
              onClick={() => setStatusView('prescription')}
              className={`rounded-lg px-3 py-1.5 text-sm ${
                statusView === 'prescription'
                  ? 'bg-teal-500 text-slate-950'
                  : 'border border-slate-700 text-slate-300'
              }`}
            >
              Prescription-wise
            </button>
            <select
              value={statusFilter}
              onChange={(e) => {
                const next = e.target.value
                setStatusFilter(next)
                loadStatusBoard(next)
              }}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-sm"
            >
              <option value="">All statuses</option>
              <option value="given">Prescription given</option>
              <option value="partial">Partially given</option>
              <option value="not_given">Not given</option>
            </select>
            <button
              type="button"
              onClick={() => loadStatusBoard(statusFilter)}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm text-slate-300"
            >
              Refresh
            </button>
          </div>

          {!statusReady && <GlassLoader variant="list" label="Loading prescription status…" />}

          {statusReady && statusBoard?.counts && (
            <div className="grid gap-3 sm:grid-cols-4">
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-sm">
                <p className="text-slate-500">Patients</p>
                <p className="text-lg font-semibold text-slate-100">
                  {statusBoard.counts.patient_total}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-800/50 bg-emerald-950/20 p-3 text-sm">
                <p className="text-emerald-400/80">Given</p>
                <p className="text-lg font-semibold text-emerald-300">{statusBoard.counts.given}</p>
              </div>
              <div className="rounded-xl border border-amber-800/50 bg-amber-950/20 p-3 text-sm">
                <p className="text-amber-400/80">Partial</p>
                <p className="text-lg font-semibold text-amber-300">{statusBoard.counts.partial}</p>
              </div>
              <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-sm">
                <p className="text-slate-500">Not given</p>
                <p className="text-lg font-semibold text-slate-200">{statusBoard.counts.not_given}</p>
              </div>
            </div>
          )}

          {statusReady && statusView === 'patient' && (
            <div className="space-y-3">
              {statusBoard && (statusBoard?.by_patient || []).length === 0 && (
                <p className="text-sm text-slate-500">No issued prescriptions found.</p>
              )}
              {(statusBoard?.by_patient || []).map((p) => (
                <article
                  key={p.patient_id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-medium text-slate-100">{p.patient_name}</p>
                      <p className="text-xs text-slate-500">{p.patient_code}</p>
                    </div>
                    <p className="text-xs text-slate-400">
                      {p.given_count} given · {p.partial_count} partial · {p.not_given_count} not
                      given
                    </p>
                  </div>
                  <div className="space-y-2">
                    {p.prescriptions.map((rx) => (
                      <div
                        key={rx.prescription_id}
                        className="rounded-xl border border-slate-800 bg-slate-950/50 px-3 py-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs text-teal-300">
                              {rx.prescription_number}
                            </p>
                            <p className="text-xs text-slate-500">Dr. {rx.doctor_name}</p>
                          </div>
                          {dispenseBadge(rx.dispense_status, rx.dispense_status_label)}
                        </div>
                        <p className="mt-2 text-xs text-slate-400">
                          {rx.given_lines}/{rx.prescribed_lines} medicine lines given
                          {rx.last_given_at ? ` · last given ${rx.last_given_at}` : ''}
                        </p>
                        <ul className="mt-2 space-y-1 text-xs text-slate-500">
                          {(rx.items || []).map((item) => (
                            <li key={item.prescription_item_id}>
                              {item.medicine_name}: {item.given_qty}/{item.prescribed_qty}{' '}
                              {dispenseBadge(
                                item.line_status,
                                item.line_status === 'given'
                                  ? 'given'
                                  : item.line_status === 'partial'
                                    ? 'partial'
                                    : 'not given',
                              )}
                            </li>
                          ))}
                        </ul>
                        {rx.dispense_status !== 'given' && (
                          <button
                            type="button"
                            className="mt-2 text-xs text-teal-400 hover:underline"
                            onClick={() => {
                              setDispenseForm((f) => ({
                                ...f,
                                prescription_id: String(rx.prescription_id),
                              }))
                              setTab('dispense')
                            }}
                          >
                            Give medicines →
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                </article>
              ))}
            </div>
          )}

          {statusReady && statusView === 'prescription' && (
            <div className="space-y-3">
              {statusBoard && (statusBoard?.by_prescription || []).length === 0 && (
                <p className="text-sm text-slate-500">No issued prescriptions found.</p>
              )}
              {(statusBoard?.by_prescription || []).map((rx) => (
                <article
                  key={rx.prescription_id}
                  className="rounded-2xl border border-slate-800 bg-slate-900/70 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-sm text-teal-300">{rx.prescription_number}</p>
                      <p className="mt-1 text-sm text-slate-100">
                        {rx.patient_name}{' '}
                        <span className="text-xs text-slate-500">({rx.patient_code})</span>
                      </p>
                      <p className="text-xs text-slate-500">Dr. {rx.doctor_name}</p>
                    </div>
                    {dispenseBadge(rx.dispense_status, rx.dispense_status_label)}
                  </div>
                  <p className="mt-2 text-xs text-slate-400">
                    {rx.given_lines}/{rx.prescribed_lines} lines given
                    {rx.last_given_at ? ` · last given ${rx.last_given_at}` : ''}
                  </p>
                  <div className="mt-3 overflow-x-auto">
                    <table className="min-w-full text-left text-xs">
                      <thead className="text-slate-500">
                        <tr>
                          <th className="py-1 pr-3 font-medium">Medicine</th>
                          <th className="py-1 pr-3 font-medium">Prescribed</th>
                          <th className="py-1 pr-3 font-medium">Given</th>
                          <th className="py-1 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(rx.items || []).map((item) => (
                          <tr key={item.prescription_item_id} className="border-t border-slate-800">
                            <td className="py-1.5 pr-3 text-slate-200">{item.medicine_name}</td>
                            <td className="py-1.5 pr-3 text-slate-400">{item.prescribed_qty}</td>
                            <td className="py-1.5 pr-3 text-slate-400">{item.given_qty}</td>
                            <td className="py-1.5">
                              {dispenseBadge(
                                item.line_status,
                                item.line_status === 'given'
                                  ? 'given'
                                  : item.line_status === 'partial'
                                    ? 'partial'
                                    : 'not given',
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                  {(rx.orders || []).length > 0 && (
                    <p className="mt-2 text-xs text-slate-500">
                      Orders:{' '}
                      {rx.orders
                        .map((o) => `${o.order_number} (${o.status})`)
                        .join(' · ')}
                    </p>
                  )}
                  {rx.dispense_status !== 'given' && (
                    <button
                      type="button"
                      className="mt-3 text-xs text-teal-400 hover:underline"
                      onClick={() => {
                        setDispenseForm((f) => ({
                          ...f,
                          prescription_id: String(rx.prescription_id),
                        }))
                        setTab('dispense')
                      }}
                    >
                      Give medicines →
                    </button>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === 'dispense' && canFulfill && (
        <form
          onSubmit={handleDispense}
          className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
        >
          <h2 className="text-sm font-medium text-slate-300">Give medicines from prescription</h2>
          <p className="text-xs text-slate-500">
            Quantity given x medicine price creates a Medicine fee bill for the patient to pay.
          </p>
          <label className="block text-sm">
            <span className="text-slate-400">Issued prescription</span>
            <select
              required
              value={dispenseForm.prescription_id}
              onChange={(e) =>
                setDispenseForm((f) => ({ ...f, prescription_id: e.target.value }))
              }
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            >
              <option value="">Select prescription</option>
              {issuedRx.map((rx) => {
                const st = statusByRxId[rx.id]
                const label = st?.dispense_status_label
                  ? ` · ${st.dispense_status_label}`
                  : ''
                return (
                  <option key={rx.id} value={rx.id}>
                    {rx.prescription_number} · {rx.patient_name}
                    {label}
                  </option>
                )
              })}
            </select>
          </label>
          {statusByRxId[String(dispenseForm.prescription_id)] && (
            <div className="flex items-center gap-2 text-sm">
              {dispenseBadge(
                statusByRxId[String(dispenseForm.prescription_id)].dispense_status,
                statusByRxId[String(dispenseForm.prescription_id)].dispense_status_label,
              )}
            </div>
          )}

          {selectedRx?.items?.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs text-slate-500">Quantity to give (from prescription)</p>
              {selectedRx.items.map((item) =>
                item.medicine_id ? (
                  <div
                    key={item.id || item.medicine_id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-800 px-3 py-2 text-sm"
                  >
                    <span>
                      {item.medicine_name}
                      <span className="ml-2 text-xs text-slate-500">
                        {item.dosage} · {item.frequency}
                      </span>
                    </span>
                    <input
                      type="number"
                      min={1}
                      max={999}
                      value={dispenseQty[item.medicine_id] ?? item.quantity ?? 1}
                      onChange={(e) =>
                        setDispenseQty((q) => ({
                          ...q,
                          [item.medicine_id]: e.target.value,
                        }))
                      }
                      className="w-24 rounded border border-slate-700 bg-slate-950 px-2 py-1"
                    />
                  </div>
                ) : (
                  <p key={item.id} className="text-xs text-amber-300">
                    {item.medicine_name} is not linked to pharmacy stock.
                  </p>
                ),
              )}
            </div>
          )}

          <label className="block text-sm">
            <span className="text-slate-400">Notes (optional)</span>
            <input
              value={dispenseForm.notes}
              onChange={(e) => setDispenseForm((f) => ({ ...f, notes: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2"
            />
          </label>

          <button
            type="submit"
            disabled={busy}
            className="rounded-xl bg-teal-500 px-5 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-50"
          >
            {busy ? 'Dispensing...' : 'Give medicines & update stock'}
          </button>
        </form>
      )}

      {tab === 'orders' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <form onSubmit={handleCreateOrder} className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h2 className="text-sm font-medium text-slate-300">Create walk-in order</h2>
            <select
              required
              value={orderForm.patient_id}
              onChange={(e) => setOrderForm((f) => ({ ...f, patient_id: e.target.value }))}
              className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="">Patient</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patient_code} - {p.full_name}
                </option>
              ))}
            </select>
            <div className="flex gap-2">
              <select
                value={orderForm.medicine_id}
                onChange={(e) => setOrderForm((f) => ({ ...f, medicine_id: e.target.value }))}
                className="flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              >
                <option value="">Medicine</option>
                {medicines.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({money(m.unit_price)})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min="1"
                value={orderForm.quantity}
                onChange={(e) => setOrderForm((f) => ({ ...f, quantity: e.target.value }))}
                className="w-20 rounded-lg border border-slate-700 bg-slate-950 px-2 py-2 text-sm"
              />
              <button type="button" onClick={addToCart} className="rounded-lg border border-teal-500/40 px-3 text-sm text-teal-300">
                Add
              </button>
            </div>
            {cart.map((c) => (
              <p key={c.medicine_id} className="text-sm text-slate-400">
                {c.name} × {c.quantity}
              </p>
            ))}
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-teal-500 px-4 py-2 text-sm font-medium text-slate-950 disabled:opacity-60"
            >
              Create order
            </button>
          </form>

          <div className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <h2 className="text-sm font-medium text-slate-300">Recent orders</h2>
            {!ordersReady && <GlassLoader variant="list" label="Loading orders…" />}
            {ordersReady && orders.length === 0 && (
              <p className="text-sm text-slate-500">No orders yet.</p>
            )}
            {ordersReady && orders.map((o) => (
              <div key={o.id} className="rounded-xl border border-slate-800 px-4 py-3 text-sm">
                <div className="flex justify-between gap-2">
                  <p className="font-mono text-xs text-teal-300">{o.order_number}</p>
                  <span className="text-xs text-slate-500">{o.status}</span>
                </div>
                <p className="mt-1 text-slate-200">
                  {o.patient_name} · {money(o.total_amount)}
                </p>
                <div className="mt-2 flex gap-3">
                  {canFulfill && o.status === 'pending' && (
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await fulfillPharmacyOrder(o.id)
                          setMessage('Fulfilled')
                          await loadOrders(orderPage)
                        } catch (err) {
                          setError(err?.response?.data?.message || err.message)
                        }
                      }}
                      className="text-teal-400 hover:underline"
                    >
                      Fulfill
                    </button>
                  )}
                  {o.status === 'pending' && (
                    <button
                      type="button"
                      onClick={async () => {
                        await cancelPharmacyOrder(o.id)
                        await loadOrders(orderPage)
                      }}
                      className="text-red-400 hover:underline"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            ))}
            {orderPagination && (
              <div className="flex gap-2 text-sm">
                <button
                  type="button"
                  disabled={orderPage <= 1}
                  onClick={() => setOrderPage((p) => p - 1)}
                  className="rounded border border-slate-700 px-2 py-1 disabled:opacity-40"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={orderPage >= orderPagination.total_pages}
                  onClick={() => setOrderPage((p) => p + 1)}
                  className="rounded border border-slate-700 px-2 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'inventory' && canManageInv && (
        <div className="space-y-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              setBusy(true)
              setError('')
              setMessage('')
              try {
                const price = Number(newMed.unit_price)
                const stockQty = Number(newMed.stock_qty)
                if (!String(newMed.name || '').trim()) {
                  throw new Error('Medicine name is required')
                }
                if (Number.isNaN(price) || price < 0) {
                  throw new Error('Enter a valid unit price')
                }
                if (Number.isNaN(stockQty) || stockQty < 0) {
                  throw new Error('Enter a valid opening stock quantity')
                }
                const res = await createPharmacyMedicine({
                  name: String(newMed.name).trim(),
                  strength: String(newMed.strength || '').trim() || null,
                  form: newMed.form || 'Tablet',
                  unit_price: price,
                  stock_qty: stockQty,
                  reorder_level: Math.max(0, Number(newMed.reorder_level) || 10),
                })
                const created = res?.data?.medicine
                setMessage(
                  created
                    ? `Added ${created.name} (${created.sku}) · stock ${created.stock_qty}`
                    : 'Medicine added',
                )
                setNewMed({
                  name: '',
                  strength: '',
                  form: 'Tablet',
                  unit_price: '',
                  stock_qty: '0',
                  reorder_level: '10',
                })
                setMedPage(1)
                await loadMedicines(1, '')
                setMedQuery('')
              } catch (err) {
                setError(err?.response?.data?.message || err.message || 'Could not add medicine')
              } finally {
                setBusy(false)
              }
            }}
            className="space-y-3 rounded-2xl border border-slate-800 bg-slate-900/70 p-5"
          >
            <div>
              <p className="text-sm font-medium text-slate-200">Add medicine to inventory</p>
              <p className="mt-1 text-xs text-slate-500">
                Creates a catalog item with opening stock. Medical staff can later request restocks.
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">
                <span className="text-slate-400">Name</span>
                <input
                  required
                  placeholder="e.g. Amoxicillin"
                  value={newMed.name}
                  onChange={(e) => setNewMed((m) => ({ ...m, name: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="text-slate-400">Strength</span>
                <input
                  placeholder="e.g. 250 mg"
                  value={newMed.strength}
                  onChange={(e) => setNewMed((m) => ({ ...m, strength: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="text-slate-400">Form</span>
                <select
                  value={newMed.form}
                  onChange={(e) => setNewMed((m) => ({ ...m, form: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                >
                  <option>Tablet</option>
                  <option>Capsule</option>
                  <option>Syrup</option>
                  <option>Injection</option>
                  <option>Cream</option>
                  <option>Sachet</option>
                  <option>Other</option>
                </select>
              </label>
              <label className="block text-sm">
                <span className="text-slate-400">Unit price (INR)</span>
                <input
                  required
                  type="number"
                  min="0"
                  step="0.01"
                  placeholder="0.00"
                  value={newMed.unit_price}
                  onChange={(e) => setNewMed((m) => ({ ...m, unit_price: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="text-slate-400">Opening stock qty</span>
                <input
                  required
                  type="number"
                  min="0"
                  step="1"
                  placeholder="0"
                  value={newMed.stock_qty}
                  onChange={(e) => setNewMed((m) => ({ ...m, stock_qty: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
              </label>
              <label className="block text-sm">
                <span className="text-slate-400">Reorder level</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  placeholder="10"
                  value={newMed.reorder_level}
                  onChange={(e) => setNewMed((m) => ({ ...m, reorder_level: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
                />
              </label>
            </div>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 disabled:opacity-60"
            >
              {busy ? 'Adding...' : 'Add medicine'}
            </button>
          </form>

          <div className="flex flex-wrap items-end gap-2">
            <label className="block min-w-[12rem] flex-1 text-sm">
              <span className="text-slate-400">Search inventory</span>
              <input
                value={medQuery}
                onChange={(e) => setMedQuery(e.target.value)}
                placeholder="Name or SKU"
                className="mt-1 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
              />
            </label>
            <button
              type="button"
              onClick={() => {
                setMedPage(1)
                loadMedicines(1, medQuery)
              }}
              className="rounded-lg border border-slate-700 px-3 py-2 text-sm hover:border-teal-500"
            >
              Search
            </button>
          </div>

          <div className="overflow-hidden rounded-2xl border border-slate-800">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-800 text-slate-400">
                <tr>
                  <th className="px-4 py-3">Medicine</th>
                  <th className="px-4 py-3">SKU</th>
                  <th className="px-4 py-3">Price</th>
                  <th className="px-4 py-3">Stock</th>
                  <th className="px-4 py-3">Adjust</th>
                </tr>
              </thead>
              <tbody>
                {!medicinesReady && (
                  <tr>
                    <td colSpan={5} className="px-4 py-4">
                      <GlassLoader variant="list" label="Loading inventory…" />
                    </td>
                  </tr>
                )}
                {medicinesReady && medicines.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-slate-500">
                      No medicines in this list.
                    </td>
                  </tr>
                )}
                {medicinesReady && medicines.map((m) => (
                  <tr key={m.id} className="border-t border-slate-800/80">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-100">{m.name}</p>
                      <p className="text-xs text-slate-500">
                        {[m.strength, m.form].filter(Boolean).join(' · ') || '-'}
                        {m.is_low_stock ? ' · low stock' : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-slate-400">{m.sku}</td>
                    <td className="px-4 py-3">{money(m.unit_price)}</td>
                    <td className="px-4 py-3">{m.stock_qty}</td>
                    <td className="px-4 py-3 space-x-2">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true)
                          setError('')
                          try {
                            await adjustPharmacyStock(m.id, { delta: 10 })
                            await loadMedicines(medPage, medQuery)
                          } catch (err) {
                            setError(err?.response?.data?.message || err.message)
                          } finally {
                            setBusy(false)
                          }
                        }}
                        className="text-teal-400 hover:underline disabled:opacity-50"
                      >
                        +10
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={async () => {
                          setBusy(true)
                          setError('')
                          try {
                            await adjustPharmacyStock(m.id, { delta: -1 })
                            await loadMedicines(medPage, medQuery)
                          } catch (err) {
                            setError(err?.response?.data?.message || err.message)
                          } finally {
                            setBusy(false)
                          }
                        }}
                        className="text-red-400 hover:underline disabled:opacity-50"
                      >
                        -1
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {medPagination && (
            <div className="flex gap-2">
              <button
                type="button"
                disabled={medPage <= 1 || busy}
                onClick={() => setMedPage((p) => p - 1)}
                className="rounded border border-slate-700 px-2 py-1 text-sm disabled:opacity-40"
              >
                Prev
              </button>
              <span className="self-center text-xs text-slate-500">
                Page {medPagination.page} / {medPagination.total_pages}
              </span>
              <button
                type="button"
                disabled={medPage >= medPagination.total_pages || busy}
                onClick={() => setMedPage((p) => p + 1)}
                className="rounded border border-slate-700 px-2 py-1 text-sm disabled:opacity-40"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'stock' && canManageInv && !stockReady && (
        <GlassLoader variant="list" label="Loading stock…" />
      )}

      {tab === 'stock' && canManageInv && stockReady && stock && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="cp-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>
                Total medicines
              </p>
              <p className="mt-1 text-2xl font-bold" style={{ color: 'var(--cp-accent)' }}>
                {stock.totals?.medicines ?? stock.items?.length ?? 0}
              </p>
            </div>
            <div className="cp-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>
                Total units in stock
              </p>
              <p className="mt-1 text-2xl font-bold" style={{ color: 'var(--cp-text)' }}>
                {stock.totals?.units ?? 0}
              </p>
            </div>
            <div className="cp-card p-4">
              <p className="text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>
                Low stock alerts
              </p>
              <p className="mt-1 text-2xl font-bold" style={{ color: 'var(--cp-danger)' }}>
                {stock.totals?.low_stock ?? stock.low_stock?.length ?? 0}
              </p>
            </div>
          </div>

          {(stock.low_stock || []).length > 0 && (
            <section
              className="cp-card space-y-2 p-5"
              style={{ borderColor: 'var(--cp-warn-border)', background: 'var(--cp-warn-bg)' }}
            >
              <h2 className="text-sm font-semibold" style={{ color: 'var(--cp-warn-text)' }}>
                Low stock medicines ({stock.low_stock.length})
              </h2>
              <div className="grid gap-2 sm:grid-cols-2">
                {stock.low_stock.map((m) => (
                  <div
                    key={m.id}
                    className="flex items-center justify-between rounded-lg border px-3 py-2 text-sm"
                    style={{ borderColor: 'var(--cp-warn-border)', background: 'var(--cp-bg-elevated)' }}
                  >
                    <div>
                      <p className="font-medium" style={{ color: 'var(--cp-text)' }}>
                        {m.name} {m.strength ? `(${m.strength})` : ''}
                      </p>
                      <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                        {m.sku} · Reorder at {m.reorder_level}
                      </p>
                    </div>
                    <span className="cp-badge" style={{ color: 'var(--cp-danger)' }}>
                      {m.stock_qty} left
                    </span>
                  </div>
                ))}
              </div>
            </section>
          )}

          <section className="cp-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="cp-table">
                <thead>
                  <tr>
                    <th>SKU</th>
                    <th>Medicine</th>
                    <th>Form</th>
                    <th>Price</th>
                    <th>Stock</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {(stock.items || []).map((m) => (
                    <tr key={m.id}>
                      <td className="font-mono text-xs" style={{ color: 'var(--cp-accent)' }}>
                        {m.sku}
                      </td>
                      <td>
                        <p className="font-medium" style={{ color: 'var(--cp-text)' }}>
                          {m.name}
                        </p>
                        {m.strength ? (
                          <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                            {m.strength}
                          </p>
                        ) : null}
                      </td>
                      <td style={{ color: 'var(--cp-muted)' }}>{m.form}</td>
                      <td style={{ color: 'var(--cp-text)' }}>₹{Number(m.unit_price || 0).toFixed(2)}</td>
                      <td className="font-semibold" style={{ color: 'var(--cp-text)' }}>
                        {m.stock_qty}
                      </td>
                      <td>
                        <span
                          className="cp-badge"
                          style={m.is_low_stock ? { color: 'var(--cp-danger)' } : { color: 'var(--cp-accent)' }}
                        >
                          {m.is_low_stock ? 'Low stock' : 'In stock'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {(stock.items || []).length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
                        No medicines in stock yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </main>
  )
}

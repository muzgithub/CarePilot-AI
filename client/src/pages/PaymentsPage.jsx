import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import AppPageShell, { ErpKpiCard } from '../components/AppPageShell'
import CareProgressBar from '../components/CareProgressBar'
import PageNextStep from '../components/PageNextStep'
import ResponsiveDataTable from '../components/ResponsiveDataTable'
import {
  collectManualPayment,
  createPaymentGatewayOrder,
  fetchPatients,
  fetchPayableItems,
  fetchPaymentGatewayConfig,
  fetchPayments,
  sendPaymentReminder,
  simulateBatchPayment,
  simulatePayment,
  verifyPaymentGateway,
} from '../api/client'
import ManualCollectModal from '../components/ManualCollectModal'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { formatINR } from '../lib/currency'
import { downloadCombinedInvoicePdf, downloadInvoicePdf } from '../lib/pdfDocs'
import { openRazorpayCheckout } from '../lib/razorpayCheckout'

const PATIENT_METHODS = [
  { id: 'online', label: 'Pay online', icon: '🔒', hint: 'Razorpay test gateway (UPI / Card / Netbanking)' },
  { id: 'demo', label: 'Demo checkout', icon: '🧪', hint: 'Simulated pay when testing without gateway keys' },
]

const DESK_METHODS = [
  { id: 'upi', label: 'UPI', icon: '📱', hint: 'Demo UPI simulation' },
  { id: 'card', label: 'Card', icon: '💳', hint: 'Demo card simulation' },
  { id: 'cash', label: 'Cash at desk', icon: '💵', hint: 'Pay at clinic — staff will confirm' },
]

const STATUS_FILTERS = [
  { id: '', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'paid', label: 'Paid' },
  { id: 'failed', label: 'Failed' },
]

export default function PaymentsPage() {
  const { user } = useAuth()
  const isStaff = ['admin', 'navigator', 'doctor', 'medical'].includes(user?.role)

  if (isStaff) return <StaffPaymentsView />
  return <PatientPaymentsView />
}

function PatientPaymentsView() {
  const navigate = useNavigate()
  const { t } = useLanguage()
  const [tab, setTab] = useState('pay')
  const [payable, setPayable] = useState([])
  const [history, setHistory] = useState([])
  const [selectedKeys, setSelectedKeys] = useState(() => new Set())
  const [method, setMethod] = useState('upi')
  const [upiId, setUpiId] = useState('patient@upi')
  const [cardLast4, setCardLast4] = useState('4242')
  const [showDetails, setShowDetails] = useState(false)
  const [historyFilter, setHistoryFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [paying, setPaying] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [gateway, setGateway] = useState(null)
  const [payMode, setPayMode] = useState('online')

  const totalDue = useMemo(
    () => payable.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [payable],
  )

  const selectedItems = useMemo(
    () => payable.filter((item) => selectedKeys.has(itemKey(item))),
    [payable, selectedKeys],
  )

  const selectedTotal = useMemo(
    () => selectedItems.reduce((sum, item) => sum + Number(item.amount || 0), 0),
    [selectedItems],
  )

  const filteredHistory = useMemo(() => {
    if (!historyFilter) return history
    return history.filter((p) => p.status === historyFilter)
  }, [history, historyFilter])

  function toggleSelect(key) {
    setSelectedKeys((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  function selectAll() {
    setSelectedKeys(new Set(payable.map(itemKey)))
  }

  function clearSelection() {
    setSelectedKeys(new Set())
  }

  async function load() {
    setLoading(true)
    setError('')
    try {
      const [payRes, histRes] = await Promise.all([
        fetchPayableItems(),
        fetchPayments({ page: 1, perPage: 20 }),
      ])
      const items = payRes?.data?.items || []
      setPayable(items)
      setHistory(histRes?.data?.items || [])
      setSelectedKeys((prev) => {
        const next = new Set()
        for (const item of items) {
          const key = itemKey(item)
          if (prev.has(key)) next.add(key)
        }
        if (next.size === 0 && items.length) next.add(itemKey(items[0]))
        return next
      })
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load payments')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchPaymentGatewayConfig()
      .then((res) => {
        const cfg = res?.data?.enabled != null ? res.data : res?.data ?? res
        setGateway(cfg)
        if (cfg?.enabled) setPayMode('online')
        else setPayMode('demo')
      })
      .catch(() => {
        setGateway({ enabled: false, simulated_fallback: true })
        setPayMode('demo')
      })
    load()
  }, [])

  function itemsPayload() {
    return selectedItems.map((item) =>
      item.type === 'appointment'
        ? { appointment_id: item.appointment_id }
        : { pharmacy_order_id: item.pharmacy_order_id },
    )
  }

  async function handlePay(e) {
    e?.preventDefault()
    if (selectedItems.length === 0) {
      setError('Select at least one bill to pay')
      return
    }
    if (payMode === 'online' && method === 'cash') {
      setMessage('Visit the clinic desk — staff will mark your payment as received.')
      return
    }
    setPaying(true)
    setError('')
    setMessage('')
    try {
      if (payMode === 'online' && gateway?.enabled) {
        const orderRes = await createPaymentGatewayOrder({ items: itemsPayload() })
        const order = orderRes?.data
        const gw = order?.gateway || gateway
        const razorpayResult = await openRazorpayCheckout({
          keyId: gw.key_id,
          orderId: order.order_id,
          amountPaise: order.amount_paise,
          patientName: order.patient?.name,
          patientEmail: order.patient?.email,
          patientPhone: order.patient?.contact,
          description: `CarePilot · ${selectedItems.length} bill(s)`,
        })
        const verifyRes = await verifyPaymentGateway(razorpayResult)
        const data = verifyRes?.data
        const payment = data?.payment || data?.payments?.[0]
        if (payment?.status === 'paid') {
          navigate(`/app/payments/${payment.id}/success`, {
            state: data.payments?.length > 1 ? { batch: data } : undefined,
          })
          return
        }
        setMessage('Payment verification failed')
        await load()
        return
      }

      const base = { method: method === 'cash' ? 'cash' : method }
      if (method === 'upi') base.upi_id = upiId
      if (method === 'card') base.card_last4 = cardLast4

      if (selectedItems.length === 1) {
        const selected = selectedItems[0]
        const payload = {
          ...base,
          ...(selected.type === 'appointment'
            ? { appointment_id: selected.appointment_id }
            : { pharmacy_order_id: selected.pharmacy_order_id }),
        }
        const res = await simulatePayment(payload)
        const payment = res?.data?.payment
        if (payment?.status === 'paid') {
          navigate(`/app/payments/${payment.id}/success`)
          return
        }
        setMessage(res?.message || 'Payment was not successful')
      } else {
        const res = await simulateBatchPayment({ ...base, items: itemsPayload() })
        const data = res?.data
        const payments = data?.payments || []
        if (payments.length && payments.every((p) => p.status === 'paid')) {
          navigate(`/app/payments/${payments[0].id}/success`, { state: { batch: data } })
          return
        }
        setMessage(res?.message || 'Combined payment was not fully successful')
      }
      await load()
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Payment failed'
      if (msg !== 'Payment cancelled') setError(msg)
    } finally {
      setPaying(false)
    }
  }

  return (
    <AppPageShell
      title={t('payments') || 'Payments'}
      subtitle="Pay visit and medicine bills · download invoice PDF after payment"
      breadcrumbs={[
        { label: 'ERP', to: '/app/home' },
        { label: t('payments') || 'Payments' },
      ]}
    >
      <CareProgressBar className="mb-4" />
      <PageNextStep showSecondary={false} className="mb-4" />

      {!loading && payable.length > 0 && (
        <section className="cp-payments-due-hero mb-5">
          <div className="cp-payments-due-hero-inner">
            <div className="cp-payments-due-hero-copy">
              <p className="cp-payments-due-label">Total amount due</p>
              <p className="cp-payments-due-amount">{formatINR(totalDue)}</p>
              <p className="cp-payments-due-meta">
                {payable.length} unpaid bill{payable.length === 1 ? '' : 's'}
                {selectedItems.length > 0 && (
                  <>
                    {' '}
                    · <strong>{selectedItems.length} selected</strong> (
                    {formatINR(selectedTotal)})
                  </>
                )}
              </p>
            </div>
            <div className="cp-payments-due-hero-actions">
              {selectedItems.length > 1 && (
                <button
                  type="button"
                  disabled={paying}
                  onClick={handlePay}
                  className="cp-btn cp-btn-primary cp-payments-pay-all"
                >
                  {paying
                    ? 'Processing…'
                    : `Pay combined ${formatINR(selectedTotal)}`}
                </button>
              )}
              {selectedItems.length === 1 && (
                <button
                  type="button"
                  disabled={paying}
                  onClick={handlePay}
                  className="cp-btn cp-btn-primary cp-payments-pay-all"
                >
                  {paying ? 'Processing…' : `Pay ${formatINR(selectedTotal)} now`}
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      <div className="cp-app-toolbar mb-4">
        {[
          { id: 'pay', label: 'Pay now', count: payable.length },
          { id: 'history', label: 'History', count: history.length },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`cp-btn text-sm ${tab === item.id ? 'cp-btn-primary' : ''}`}
          >
            {item.label}
            {item.count > 0 ? ` (${item.count})` : ''}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ color: 'var(--cp-muted)' }}>Loading bills…</p>
      ) : tab === 'pay' ? (
        <PatientPayPanel
          payable={payable}
          selectedKeys={selectedKeys}
          onToggle={toggleSelect}
          onSelectAll={selectAll}
          onClearSelection={clearSelection}
          selectedItems={selectedItems}
          selectedTotal={selectedTotal}
          gateway={gateway}
          payMode={payMode}
          onPayMode={setPayMode}
          method={method}
          onMethod={setMethod}
          upiId={upiId}
          onUpiId={setUpiId}
          cardLast4={cardLast4}
          onCardLast4={setCardLast4}
          showDetails={showDetails}
          onToggleDetails={() => setShowDetails((v) => !v)}
          paying={paying}
          error={error}
          message={message}
          onPay={handlePay}
        />
      ) : (
        <section className="cp-erp-panel space-y-4">
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id || 'all'}
                type="button"
                onClick={() => setHistoryFilter(f.id)}
                className={`cp-btn text-xs ${historyFilter === f.id ? 'cp-btn-primary' : ''}`}
              >
                {f.label}
              </button>
            ))}
          </div>
          {filteredHistory.length === 0 ? (
            <EmptyHistory />
          ) : (
            <div className="space-y-2">
              {filteredHistory.map((p) => (
                <PaymentCard key={p.id} payment={p} />
              ))}
            </div>
          )}
        </section>
      )}
    </AppPageShell>
  )
}

function PatientPayPanel({
  payable,
  selectedKeys,
  onToggle,
  onSelectAll,
  onClearSelection,
  selectedItems,
  selectedTotal,
  gateway,
  payMode,
  onPayMode,
  method,
  onMethod,
  upiId,
  onUpiId,
  cardLast4,
  onCardLast4,
  showDetails,
  onToggleDetails,
  paying,
  error,
  message,
  onPay,
}) {
  if (payable.length === 0) {
    return <EmptyPayable />
  }

  const allSelected = selectedKeys.size === payable.length

  return (
    <form onSubmit={onPay} className="cp-erp-panel space-y-5">
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="cp-erp-panel-title">Select bills to pay</h2>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="cp-btn text-xs" onClick={onSelectAll} disabled={allSelected}>
              Select all
            </button>
            <button
              type="button"
              className="cp-btn text-xs"
              onClick={onClearSelection}
              disabled={selectedKeys.size === 0}
            >
              Clear
            </button>
          </div>
        </div>
        <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
          Tick one or more bills — pay individually or combine into one checkout.
        </p>
        {payable.map((item) => (
          <PayableCard
            key={itemKey(item)}
            item={item}
            checked={selectedKeys.has(itemKey(item))}
            onToggle={() => onToggle(itemKey(item))}
          />
        ))}
      </div>

      <div>
        <h2 className="cp-erp-panel-title mb-3">How would you like to pay?</h2>
        <div className="grid gap-3 sm:grid-cols-2 mb-4">
          {PATIENT_METHODS.map((m) => {
            const disabled = m.id === 'online' && !gateway?.enabled
            return (
              <button
                key={m.id}
                type="button"
                disabled={disabled}
                onClick={() => onPayMode(m.id)}
                className={`cp-payments-method ${payMode === m.id ? 'is-selected' : ''} ${disabled ? 'opacity-50' : ''}`}
              >
                <span className="text-xl">{m.icon}</span>
                <p className="mt-2 font-medium">{m.label}</p>
                <p className="mt-0.5 text-xs opacity-80">
                  {disabled ? 'Add Razorpay keys in server .env' : m.hint}
                </p>
              </button>
            )
          })}
        </div>

        {payMode === 'online' && gateway?.enabled && (
          <p className="mb-3 text-xs rounded-lg px-3 py-2" style={{ background: 'var(--cp-accent-soft)', color: 'var(--cp-accent)' }}>
            Razorpay {gateway.mode === 'live' ? 'LIVE' : 'TEST'} mode — use test card 4111 1111 1111 1111, any future CVV & OTP.
          </p>
        )}

        {(payMode === 'demo' || !gateway?.enabled) && (
          <div className="grid gap-3 sm:grid-cols-3 mb-2">
            {DESK_METHODS.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => onMethod(m.id)}
                className={`cp-payments-method ${method === m.id ? 'is-selected' : ''}`}
              >
                <span className="text-xl">{m.icon}</span>
                <p className="mt-2 font-medium">{m.label}</p>
                <p className="mt-0.5 text-xs opacity-80">{m.hint}</p>
              </button>
            ))}
          </div>
        )}
      </div>

      {(payMode === 'demo' && (method === 'upi' || method === 'card')) && (
        <div>
          <button
            type="button"
            className="text-sm text-[var(--cp-accent)] hover:underline"
            onClick={onToggleDetails}
          >
            {showDetails ? 'Hide payment details' : 'Edit payment details (optional)'}
          </button>
          {showDetails && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {method === 'upi' && (
                <label className="block text-sm">
                  <span style={{ color: 'var(--cp-muted)' }}>UPI ID</span>
                  <input
                    value={upiId}
                    onChange={(e) => onUpiId(e.target.value)}
                    className="field field-input mt-1 w-full"
                    placeholder="name@upi"
                  />
                </label>
              )}
              {method === 'card' && (
                <label className="block text-sm">
                  <span style={{ color: 'var(--cp-muted)' }}>Card last 4 digits</span>
                  <input
                    value={cardLast4}
                    onChange={(e) => onCardLast4(e.target.value.replace(/\D/g, '').slice(0, 4))}
                    className="field field-input mt-1 w-full"
                    placeholder="4242"
                    maxLength={4}
                  />
                </label>
              )}
            </div>
          )}
        </div>
      )}

      {method === 'cash' && (
        <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
          Visit the clinic desk — staff will mark this bill as paid and give you a receipt.
        </p>
      )}

      {error && <p className="cp-alert cp-alert-error">{error}</p>}
      {message && <p className="cp-alert cp-alert-warn">{message}</p>}

      <div className="cp-payments-checkout-bar">
        <div>
          <p className="text-xs uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>
            {selectedItems.length > 1
              ? `Combined checkout (${selectedItems.length} bills)`
              : selectedItems.length === 1
                ? 'You pay'
                : 'Select bills above'}
          </p>
          <p className="text-2xl font-semibold">
            {selectedItems.length ? formatINR(selectedTotal) : '—'}
          </p>
        </div>
        <button
          type="submit"
          disabled={paying || selectedItems.length === 0}
          className="cp-btn cp-btn-primary min-w-[11rem] disabled:opacity-60"
        >
          {paying
            ? 'Processing…'
            : payMode === 'online' && gateway?.enabled
              ? `Pay online ${formatINR(selectedTotal)}`
              : selectedItems.length > 1
                ? `Pay combined ${formatINR(selectedTotal)}`
                : selectedItems.length === 1
                  ? `Pay ${formatINR(selectedTotal)}`
                  : 'Select bills'}
        </button>
      </div>

      <p className="text-xs text-center" style={{ color: 'var(--cp-faint)' }}>
        {payMode === 'online' && gateway?.enabled
          ? 'Secure checkout via Razorpay. Swap to live keys in server .env when going production.'
          : 'Demo checkout — no real charge unless Razorpay test mode is used.'}
      </p>
    </form>
  )
}

function StaffPaymentsView() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const canCollect = ['admin', 'navigator', 'doctor', 'medical'].includes(user?.role)
  const [history, setHistory] = useState([])
  const [summary, setSummary] = useState(null)
  const [patients, setPatients] = useState([])
  const [statusFilter, setStatusFilter] = useState('pending')
  const [patientId, setPatientId] = useState('')
  const [patientSearch, setPatientSearch] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [manualTarget, setManualTarget] = useState(null)

  async function load() {
    setLoading(true)
    setError('')
    try {
      const paymentParams = {
        page: 1,
        perPage: 50,
        ...(statusFilter ? { status: statusFilter } : {}),
        ...(patientId ? { patientId: String(patientId) } : {}),
      }
      const [histRes, patientsRes] = await Promise.all([
        fetchPayments(paymentParams),
        fetchPatients({ page: 1, perPage: 100 }),
      ])
      setHistory(histRes?.data?.items || [])
      setSummary(histRes?.data?.summary || null)
      setPatients(patientsRes?.data?.items || patientsRes?.data?.patients || [])
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load payments')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, patientId])

  const pendingRows = useMemo(
    () => history.filter((p) => p.status === 'pending'),
    [history],
  )

  const filteredPatients = useMemo(() => {
    const q = patientSearch.trim().toLowerCase()
    if (!q) return patients.slice(0, 20)
    return patients
      .filter(
        (p) =>
          String(p.full_name || '').toLowerCase().includes(q) ||
          String(p.patient_code || '').toLowerCase().includes(q),
      )
      .slice(0, 20)
  }, [patients, patientSearch])

  async function handleRemind(id) {
    setBusyId(id)
    setMessage('')
    setError('')
    try {
      await sendPaymentReminder(id)
      setMessage('Reminder sent — email + in-app notification')
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Reminder failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleManualConfirm(payload) {
    setBusyId(manualTarget?.id || 'manual')
    setError('')
    setMessage('')
    try {
      const res = await collectManualPayment(payload)
      const who = res?.data?.received_by_name || user?.full_name
      setMessage(`Payment recorded · received by ${who}`)
      setManualTarget(null)
      await load()
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Collection failed')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <AppPageShell
      title={t('payments') || 'Payments'}
      subtitle="Collect fees at desk · manual cash/card/UPI · online via Razorpay"
      breadcrumbs={[
        { label: 'ERP', to: '/app/home' },
        { label: t('payments') || 'Payments' },
      ]}
      actions={
        <Link to="/app/analytics" className="cp-btn text-sm">
          Analytics →
        </Link>
      }
    >
      <PageNextStep showSecondary={false} className="mb-4" />

      {summary && (
        <div className="cp-erp-kpi-grid mb-4">
          <ErpKpiCard
            label="Pending"
            value={String(summary.pending || 0)}
            hint={formatINR(summary.pending_amount || 0)}
            icon="⏳"
            to="/app/payments"
          />
          <ErpKpiCard
            label="Collected"
            value={String(summary.paid || 0)}
            hint={formatINR(summary.paid_amount || 0)}
            icon="✓"
          />
          <ErpKpiCard
            label="Failed"
            value={String(summary.failed || 0)}
            hint="Needs follow-up"
            icon="!"
          />
        </div>
      )}

      {message && <p className="cp-alert cp-alert-success mb-4">{message}</p>}
      {error && <p className="cp-alert cp-alert-error mb-4">{error}</p>}

      {!loading && statusFilter === 'pending' && pendingRows.length > 0 && (
        <section className="cp-erp-panel mb-4 space-y-3">
          <h2 className="cp-erp-panel-title">⏳ Pending collection ({pendingRows.length})</h2>
          <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
            {canCollect
              ? 'Mark payment received at desk — your name is saved on the receipt.'
              : 'Send reminders to patients with unpaid bills.'}
          </p>
          <div className="space-y-2">
            {pendingRows.slice(0, 5).map((p) => (
              <StaffPendingRow
                key={p.id}
                payment={p}
                busy={busyId === p.id}
                canCollect={canCollect}
                onRemind={() => handleRemind(p.id)}
                onCollect={() => setManualTarget(p)}
              />
            ))}
          </div>
        </section>
      )}

      <section className="cp-erp-panel space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <h2 className="cp-erp-panel-title">Payment ledger</h2>
          <div className="flex flex-wrap gap-2">
            {STATUS_FILTERS.map((f) => (
              <button
                key={f.id || 'all'}
                type="button"
                onClick={() => setStatusFilter(f.id)}
                className={`cp-btn text-xs ${statusFilter === f.id ? 'cp-btn-primary' : ''}`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 lg:grid-cols-2">
          <label className="block text-sm">
            <span style={{ color: 'var(--cp-muted)' }}>Search patient</span>
            <input
              value={patientSearch}
              onChange={(e) => setPatientSearch(e.target.value)}
              className="field field-input mt-1 w-full"
              placeholder="Name or patient code"
            />
          </label>
          <label className="block text-sm">
            <span style={{ color: 'var(--cp-muted)' }}>Filter by patient</span>
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="field field-input mt-1 w-full"
            >
              <option value="">All patients</option>
              {filteredPatients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.full_name} ({p.patient_code})
                </option>
              ))}
            </select>
          </label>
        </div>

        {loading ? (
          <p style={{ color: 'var(--cp-muted)' }}>Loading…</p>
        ) : (
          <ResponsiveDataTable
            emptyMessage="No payments match these filters"
            rows={history}
            getRowKey={(row) => row.id}
            mobileTitle={(row) => row.payment_number || row.patient_name}
            columns={[
              {
                key: 'bill',
                label: 'Bill',
                render: (p) => (
                  <div>
                    <BillBadge payment={p} />
                    <p className="mt-1 font-mono text-xs text-[var(--cp-accent)]">
                      {p.payment_number || `#${p.id}`}
                    </p>
                  </div>
                ),
              },
              {
                key: 'patient',
                label: 'Patient',
                render: (p) => (
                  <div>
                    <p className="font-medium">{p.patient_name || '—'}</p>
                    <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                      {p.patient_code}
                      {p.doctor_name ? ` · Dr. ${p.doctor_name}` : ''}
                    </p>
                  </div>
                ),
              },
              {
                key: 'amount',
                label: 'Amount',
                render: (p) => <span className="font-medium">{formatINR(p.amount)}</span>,
              },
              {
                key: 'status',
                label: 'Status',
                render: (p) => <StatusBadge status={p.status} />,
              },
              {
                key: 'received',
                label: 'Received by',
                render: (p) =>
                  p.received_by_name ? (
                    <span className="text-xs">
                      {p.received_by_name}
                      {p.received_by_role ? ` (${p.received_by_role})` : ''}
                    </span>
                  ) : (
                    <span className="text-xs" style={{ color: 'var(--cp-muted)' }}>
                      {p.payment_channel === 'razorpay' ? 'Razorpay online' : '-'}
                    </span>
                  ),
              },
              {
                key: 'actions',
                label: 'Actions',
                render: (p) => (
                  <div className="flex flex-wrap gap-2">
                    {p.status === 'paid' && (
                      <>
                        <Link to={`/app/payments/${p.id}/success`} className="cp-btn text-xs">
                          Receipt
                        </Link>
                        <button
                          type="button"
                          className="cp-btn text-xs"
                          onClick={() => void downloadInvoicePdf(p)}
                        >
                          PDF
                        </button>
                      </>
                    )}
                    {p.status === 'pending' && (
                      <>
                        {canCollect && (
                          <button
                            type="button"
                            className="cp-btn cp-btn-primary text-xs"
                            disabled={busyId === p.id}
                            onClick={() => setManualTarget(p)}
                          >
                            Mark received
                          </button>
                        )}
                        <button
                          type="button"
                          className="cp-btn text-xs"
                          disabled={busyId === p.id}
                          onClick={() => handleRemind(p.id)}
                        >
                          Remind
                        </button>
                      </>
                    )}
                  </div>
                ),
              },
            ]}
          />
        )}
      </section>

      {manualTarget && (
        <ManualCollectModal
          payment={manualTarget}
          busy={Boolean(busyId)}
          onClose={() => setManualTarget(null)}
          onConfirm={handleManualConfirm}
        />
      )}
    </AppPageShell>
  )
}

function StaffPendingRow({ payment, busy, canCollect, onRemind, onCollect }) {
  return (
    <article className="cp-payments-pending-row">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <BillBadge payment={payment} />
          <span className="font-medium">{payment.patient_name}</span>
          <span className="text-sm font-semibold">{formatINR(payment.amount)}</span>
        </div>
        <p className="mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
          {payment.appointment_number || payment.pharmacy_order_number || payment.payment_number}
          {payment.doctor_name ? ` · Dr. ${payment.doctor_name}` : ''}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {canCollect && (
          <button
            type="button"
            disabled={busy}
            onClick={onCollect}
            className="cp-btn cp-btn-primary text-xs"
          >
            Mark received
          </button>
        )}
        <button type="button" disabled={busy} onClick={onRemind} className="cp-btn text-xs">
          Send reminder
        </button>
      </div>
    </article>
  )
}

function PayableCard({ item, checked, onToggle }) {
  const badge = billLabel(item)
  const badgeClass =
    item.bill_type === 'medicine_fee' || item.type === 'pharmacy_order'
      ? 'cp-badge-sky'
      : 'cp-badge-teal'

  return (
    <label
      className={`cp-payments-bill-card block cursor-pointer ${checked ? 'is-selected' : ''}`}
    >
      <div className="flex flex-wrap items-start gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={onToggle}
          className="mt-1 h-4 w-4 shrink-0 accent-[var(--cp-accent)]"
        />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className={`cp-badge text-[0.65rem] ${badgeClass}`}>{badge}</span>
            <span className="font-mono text-sm text-[var(--cp-accent)]">{item.label}</span>
          </div>
          <p className="mt-2 text-sm" style={{ color: 'var(--cp-muted)' }}>
            {item.description}
          </p>
          {item.when && (
            <p className="mt-1 text-xs" style={{ color: 'var(--cp-faint)' }}>
              {formatWhen(item.when)}
            </p>
          )}
        </div>
        <p className="text-lg font-semibold shrink-0">{formatINR(item.amount)}</p>
      </div>
    </label>
  )
}

function PaymentCard({ payment }) {
  return (
    <article className="cp-payments-history-card">
      <Link
        to={payment.status === 'paid' ? `/app/payments/${payment.id}/success` : '/app/payments'}
        className="min-w-0 flex-1 hover:opacity-90"
      >
        <div className="flex flex-wrap items-center gap-2">
          <BillBadge payment={payment} />
          <StatusBadge status={payment.status} />
          <span className="font-mono text-sm text-[var(--cp-accent)]">
            {payment.payment_number || `#${payment.id}`}
          </span>
        </div>
        <p className="mt-1 text-xs" style={{ color: 'var(--cp-muted)' }}>
          {payment.method?.toUpperCase()}
          {payment.paid_at ? ` · ${formatWhen(payment.paid_at)}` : ''}
          {payment.received_by_name
            ? ` · Received by ${payment.received_by_name}`
            : payment.payment_channel === 'razorpay'
              ? ' · Razorpay online'
              : ''}
          {payment.doctor_name ? ` · Dr. ${payment.doctor_name}` : ''}
        </p>
      </Link>
      <div className="flex items-center gap-2 shrink-0">
        <span className="font-medium">{formatINR(payment.amount)}</span>
        {payment.status === 'paid' && (
          <button
            type="button"
            className="cp-btn text-xs"
            onClick={() => {
              if (payment.batch_payments?.length > 1) {
                void downloadCombinedInvoicePdf({
                  payments: payment.batch_payments,
                  total: payment.batch_total,
                })
              } else {
                void downloadInvoicePdf(payment)
              }
            }}
          >
            Invoice
          </button>
        )}
      </div>
    </article>
  )
}

function BillBadge({ payment }) {
  const label = billLabel(payment)
  const isMed =
    payment.bill_type === 'medicine_fee' ||
    (!payment.appointment_id && payment.pharmacy_order_id)
  return (
    <span className={`cp-badge text-[0.65rem] ${isMed ? 'cp-badge-sky' : 'cp-badge-teal'}`}>
      {label}
    </span>
  )
}

function StatusBadge({ status }) {
  const map = {
    pending: 'cp-badge-amber',
    paid: 'cp-badge-teal',
    failed: 'cp-badge-rose',
  }
  const label = status === 'paid' ? 'paid' : status
  return <span className={`cp-badge text-[0.65rem] ${map[status] || ''}`}>{label}</span>
}

function EmptyPayable() {
  return (
    <section className="cp-erp-panel text-center py-10 space-y-4">
      <p className="text-4xl" aria-hidden="true">
        ✓
      </p>
      <div>
        <h2 className="text-lg font-semibold">All caught up — nothing to pay</h2>
        <p className="mt-2 text-sm max-w-md mx-auto" style={{ color: 'var(--cp-muted)' }}>
          Doctor fee appears after your visit is marked complete. Medicine fee appears after the
          pharmacy gives your medicines.
        </p>
      </div>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link to="/app/appointments" className="cp-btn">
          My visits
        </Link>
        <Link to="/app/prescriptions" className="cp-btn">
          Prescriptions
        </Link>
        <Link to="/app/journey" className="cp-btn cp-btn-primary">
          Care journey →
        </Link>
      </div>
    </section>
  )
}

function EmptyHistory() {
  return (
    <div className="cp-table-empty text-center py-8 text-sm" style={{ color: 'var(--cp-muted)' }}>
      <p>No payments in this filter yet.</p>
      <Link to="/app/payments" className="mt-3 inline-block text-[var(--cp-accent)] hover:underline">
        Pay a bill →
      </Link>
    </div>
  )
}

function billLabel(item) {
  if (item.bill_label) return item.bill_label
  if (item.bill_type === 'doctor_fee') return 'Doctor fee'
  if (item.bill_type === 'medicine_fee') return 'Medicine fee'
  return item.type === 'appointment' ? 'Doctor fee' : 'Medicine fee'
}

function formatWhen(value) {
  try {
    return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(value),
    )
  } catch {
    return String(value || '')
  }
}

function itemKey(item) {
  return `${item.type}-${item.appointment_id || item.pharmacy_order_id}`
}

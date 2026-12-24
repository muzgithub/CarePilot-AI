import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'
import { fetchPayment } from '../api/client'
import CareProgressBar from '../components/CareProgressBar'
import GlassLoader from '../components/GlassLoader'
import { LogoMark } from '../components/CarePilotLogo'
import PageNextStep from '../components/PageNextStep'
import { useLanguage } from '../context/LanguageContext'
import { formatINR } from '../lib/currency'
import {
  downloadCombinedInvoicePdf,
  downloadInvoicePdf,
  receiptPreviewFromPayment,
} from '../lib/pdfDocs'

export default function PaymentSuccessPage() {
  const { id } = useParams()
  const location = useLocation()
  const { t } = useLanguage()
  const [payment, setPayment] = useState(null)
  const [batchFromNav, setBatchFromNav] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (location.state?.batch) {
      setBatchFromNav(location.state.batch)
    }
  }, [location.state])

  useEffect(() => {
    let active = true
    fetchPayment(id)
      .then((res) => {
        if (!active) return
        setPayment(res?.data?.payment ?? null)
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.message || err.message || 'Load failed')
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id])

  const receipt = useMemo(() => {
    if (!payment) return null
    return receiptPreviewFromPayment(payment)
  }, [payment])

  if (loading) {
    return (
      <main className="mx-auto max-w-lg px-6 py-10">
        <GlassLoader variant="page" label="Loading receipt…" />
      </main>
    )
  }

  if (error || !payment) {
    return (
      <main className="mx-auto max-w-lg px-6 py-10 space-y-4">
        <p className="text-red-400">{error || 'Payment not found'}</p>
        <Link to="/app/payments" className="text-teal-400 hover:underline">
          ← Back to payments
        </Link>
      </main>
    )
  }

  const paid = payment.status === 'paid'
  const isCombined = receipt?.isCombined || batchFromNav?.payment_count > 1

  const channelLabel =
    payment.payment_channel === 'razorpay'
      ? 'Online · Razorpay'
      : payment.payment_channel === 'manual'
        ? 'Manual desk collection'
        : 'Demo checkout'

  async function handleDownloadPdf() {
    try {
      if (isCombined && (payment.batch_payments?.length > 1 || batchFromNav)) {
        await downloadCombinedInvoicePdf(
          batchFromNav || {
            payments: payment.batch_payments,
            total: payment.batch_total,
            method: payment.method,
            paid_at: payment.paid_at,
            disclaimer: payment.disclaimer,
          },
        )
        return
      }
      await downloadInvoicePdf(payment)
    } catch {
      /* user may cancel or logo load failed silently */
    }
  }

  return (
    <main className="mx-auto max-w-xl px-6 py-10 space-y-6">
      {paid && <CareProgressBar />}
      {paid && <PageNextStep variant="compact" showSecondary={false} />}

      <article className="cp-receipt-card">
        <header className="cp-receipt-header">
          <div className="cp-receipt-brand">
            <LogoMark size={44} />
            <div>
              <p className="cp-receipt-brand-name">CarePilot</p>
              <p className="cp-receipt-brand-sub">CarePilot Medical Center</p>
            </div>
          </div>
          <div className="cp-receipt-status-wrap">
            <span className={`cp-receipt-status ${paid ? 'is-paid' : 'is-pending'}`}>
              {paid ? 'PAID' : payment.status}
            </span>
            {isCombined && <span className="cp-receipt-combined-badge">Combined · {receipt.lineItems.length} bills</span>}
          </div>
        </header>

        <div className="cp-receipt-body">
          <p className="cp-receipt-title">{paid ? 'Payment successful' : 'Payment not completed'}</p>
          <p className="cp-receipt-sub">
            {paid
              ? payment.payment_channel === 'razorpay'
                ? 'Payment confirmed via Razorpay. Download your invoice below.'
                : payment.payment_channel === 'manual'
                  ? 'Payment recorded at clinic desk. Download your invoice below.'
                  : 'Demo receipt — no real charge was made.'
              : 'The payment did not succeed.'}
          </p>

          <div className="cp-receipt-total-block">
            <p className="cp-receipt-total-label">Total paid</p>
            <p className="cp-receipt-total-amount">
              {formatINR(receipt?.total ?? payment.amount)}
            </p>
          </div>

          <dl className="cp-receipt-meta">
            <Row label="Receipt" value={payment.payment_number || `#${payment.id}`} />
            <Row label="Patient" value={`${payment.patient_name || '-'} (${payment.patient_code || '-'})`} />
            <Row label="Channel" value={channelLabel} />
            <Row label="Method" value={(payment.method || '').toUpperCase()} />
            <Row label="Reference" value={payment.reference || payment.gateway_payment_id || '-'} />
            {payment.received_by_name && (
              <Row
                label="Received by"
                value={`${payment.received_by_name}${payment.received_by_role ? ` (${payment.received_by_role})` : ''}`}
              />
            )}
            <Row label="Paid at" value={formatWhen(payment.paid_at)} />
          </dl>

          {receipt?.lineItems?.length > 0 && (
            <section className="cp-receipt-lines">
              <p className="cp-receipt-lines-title">Bill breakdown</p>
              <ul className="cp-receipt-lines-list">
                {receipt.lineItems.map((line, idx) => (
                  <li key={`${line.payment_number || idx}-${line.description}`}>
                    <div>
                      <p className="cp-receipt-line-desc">{line.description}</p>
                      <p className="cp-receipt-line-type">{line.bill_label || line.bill_type}</p>
                    </div>
                    <span className="cp-receipt-line-amt">{formatINR(line.amount)}</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <footer className="cp-receipt-footer">
          <p className="cp-receipt-disclaimer">
            {payment.disclaimer ||
              'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'}
          </p>
          <div className="cp-receipt-actions">
            {paid && (
              <button type="button" className="cp-btn cp-btn-primary" onClick={handleDownloadPdf}>
                {t('downloadInvoice') || 'Download invoice PDF'}
              </button>
            )}
            <Link to="/app/payments" className="cp-btn">
              Back to payments
            </Link>
          </div>
        </footer>
      </article>
    </main>
  )
}

function Row({ label, value }) {
  return (
    <div className="cp-receipt-row">
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function formatWhen(value) {
  if (!value) return '-'
  try {
    return new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(value),
    )
  } catch {
    return String(value)
  }
}

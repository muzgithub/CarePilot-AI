import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { LogoMark } from '../components/CarePilotLogo'
import { formatINR } from '../lib/currency'
import { openRazorpayCheckout } from '../lib/razorpayCheckout'

const PROD_API_BASE_URL = 'https://carepilot-ai-rd2i.onrender.com'

function resolvePublicApiBase() {
  const configured = (import.meta.env.VITE_API_BASE_URL || import.meta.env.VITE_API_URL || '')
    .trim()
    .replace(/\/+$/, '')
  if (configured) return configured
  const isLocalHost =
    typeof window !== 'undefined' &&
    ['localhost', '127.0.0.1'].includes(window.location.hostname)
  if (import.meta.env.DEV || isLocalHost) return ''
  return PROD_API_BASE_URL
}

const API = resolvePublicApiBase()

async function publicFetch(path, options = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { Accept: 'application/json', 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(json.message || 'Request failed')
  return json
}

export default function PublicPayPage() {
  const { token } = useParams()
  const [bill, setBill] = useState(null)
  const [gateway, setGateway] = useState(null)
  const [error, setError] = useState('')
  const [paying, setPaying] = useState(false)
  const [done, setDone] = useState(false)

  useEffect(() => {
    publicFetch(`/api/public/payments/pay/${token}`)
      .then((res) => {
        setBill(res.data?.bill)
        setGateway(res.data?.gateway)
      })
      .catch((err) => setError(err.message))
  }, [token])

  async function handlePay() {
    setPaying(true)
    setError('')
    try {
      const orderRes = await publicFetch(`/api/public/payments/pay/${token}/order`, { method: 'POST' })
      const order = orderRes.data
      const gw = order?.gateway || gateway
      if (!gw?.enabled) throw new Error('Online payment is not configured')
      const razorpayResult = await openRazorpayCheckout({
        keyId: gw.key_id,
        orderId: order.order_id,
        amountPaise: order.amount_paise,
        patientName: bill?.patient_name,
        patientEmail: bill?.patient_email,
        patientPhone: bill?.patient_phone,
        description: bill?.description,
      })
      await publicFetch(`/api/public/payments/pay/${token}/verify`, {
        method: 'POST',
        body: JSON.stringify(razorpayResult),
      })
      setDone(true)
    } catch (err) {
      if (err.message !== 'Payment cancelled') setError(err.message)
    } finally {
      setPaying(false)
    }
  }

  return (
    <main className="mx-auto max-w-md px-6 py-12 space-y-6">
      <header className="flex items-center gap-3">
        <LogoMark size={40} />
        <div>
          <p className="font-semibold">CarePilot</p>
          <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
            Secure guest payment
          </p>
        </div>
      </header>

      {error && <p className="cp-alert cp-alert-error">{error}</p>}

      {done ? (
        <article className="cp-erp-panel space-y-3 text-center">
          <p className="text-2xl">✓</p>
          <p className="font-semibold">Payment successful</p>
          <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
            Thank you. Sign in to CarePilot to download your invoice PDF.
          </p>
          <a href="/login" className="cp-btn cp-btn-primary inline-block">
            Sign in
          </a>
        </article>
      ) : !bill ? (
        <p style={{ color: 'var(--cp-muted)' }}>{error ? '' : 'Loading bill…'}</p>
      ) : (
        <article className="cp-erp-panel space-y-4">
          <div>
            <p className="text-xs uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>
              Amount due
            </p>
            <p className="text-3xl font-semibold">{formatINR(bill.amount)}</p>
          </div>
          <dl className="text-sm space-y-2">
            <div className="flex justify-between gap-2">
              <dt style={{ color: 'var(--cp-muted)' }}>Patient</dt>
              <dd>{bill.patient_name}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt style={{ color: 'var(--cp-muted)' }}>Bill</dt>
              <dd>{bill.description}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt style={{ color: 'var(--cp-muted)' }}>Reference</dt>
              <dd>{bill.payment_number}</dd>
            </div>
          </dl>
          {gateway?.enabled ? (
            <button type="button" className="cp-btn cp-btn-primary w-full" disabled={paying} onClick={handlePay}>
              {paying ? 'Processing…' : `Pay ${formatINR(bill.amount)} online`}
            </button>
          ) : (
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
              Online payment is unavailable. Please visit the clinic desk or sign in to pay.
            </p>
          )}
        </article>
      )}
    </main>
  )
}

import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { fetchPayment } from '../api/client'

export default function PaymentSuccessPage() {
  const { id } = useParams()
  const [payment, setPayment] = useState(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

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

  if (loading) {
    return <main className="mx-auto max-w-lg px-6 py-10 text-slate-400">Loading receipt...</main>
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

  return (
    <main className="mx-auto max-w-lg px-6 py-10">
      <div className="rounded-2xl border border-slate-800 bg-slate-900/80 p-8 text-center space-y-4">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-full text-2xl ${
            paid ? 'bg-teal-500/20 text-teal-300' : 'bg-amber-500/20 text-amber-200'
          }`}
        >
          {paid ? '✓' : '!'}
        </div>
        <h1 className="text-3xl font-semibold">
          {paid ? 'Payment successful' : 'Payment not completed'}
        </h1>
        <p className="text-slate-400">
          {paid
            ? 'This is a simulated CarePilot receipt. No real charge was made.'
            : 'The simulated payment did not succeed.'}
        </p>

        <div className="mt-6 space-y-2 rounded-xl border border-slate-800 bg-slate-950/60 px-4 py-4 text-left text-sm">
          <Row label="Receipt" value={payment.payment_number || `#${payment.id}`} />
          <Row label="Amount" value={`₹${Number(payment.amount).toFixed(2)}`} />
          <Row label="Method" value={(payment.method || '').toUpperCase()} />
          <Row label="Reference" value={payment.reference || '—'} />
          <Row
            label="For"
            value={
              payment.appointment_number ||
              payment.pharmacy_order_number ||
              '—'
            }
          />
          <Row label="Patient" value={payment.patient_name || '—'} />
          <Row label="Paid at" value={payment.paid_at || '—'} />
          <Row label="Status" value={payment.status} />
        </div>

        <p className="text-xs text-slate-500 pt-2">
          {payment.disclaimer ||
            'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'}
        </p>

        <div className="flex flex-wrap justify-center gap-3 pt-2">
          <Link
            to="/app/payments"
            className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400"
          >
            Back to payments
          </Link>
          <Link
            to="/app/dashboard"
            className="rounded-lg border border-slate-600 px-4 py-2.5 text-sm text-slate-300 hover:border-teal-500"
          >
            Dashboard
          </Link>
        </div>
      </div>
    </main>
  )
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between gap-4">
      <span className="text-slate-500">{label}</span>
      <span className="font-mono text-slate-200 text-right">{value}</span>
    </div>
  )
}

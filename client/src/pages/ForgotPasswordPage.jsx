import { useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ForgotPasswordPage() {
  const { forgotPassword } = useAuth()
  const [email, setEmail] = useState('patient@carepilot.local')
  const [message, setMessage] = useState('')
  const [debugToken, setDebugToken] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    setDebugToken('')
    setSubmitting(true)
    try {
      const res = await forgotPassword(email)
      setMessage(res?.data?.message || res?.message || 'Request sent')
      if (res?.data?.debug_reset_token) {
        setDebugToken(res.data.debug_reset_token)
      }
      if (res?.data?.debug_reset_url) {
        setMessage((m) => `${m} Link: ${res.data.debug_reset_url}`)
      }
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Request failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="cp-shell flex items-center justify-center p-6">
      <div className="cp-card w-full max-w-md space-y-4 p-8">
        <h1 className="text-2xl font-semibold">Forgot password</h1>
        <p style={{ color: 'var(--cp-muted)' }}>
          We email a secure reset link (SMTP when configured)
        </p>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm">
            <span style={{ color: 'var(--cp-muted)' }}>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border px-4 py-3 outline-none"
              style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-bg)' }}
            />
          </label>

          {error && (
            <p className="text-sm" style={{ color: 'var(--cp-danger)' }}>
              {error}
            </p>
          )}
          {message && (
            <p className="text-sm" style={{ color: 'var(--cp-accent)' }}>
              {message}
            </p>
          )}

          {debugToken && (
            <div
              className="rounded-xl border p-3 text-xs break-all"
              style={{
                borderColor: 'var(--cp-warn-border)',
                background: 'var(--cp-warn-bg)',
                color: 'var(--cp-warn-text)',
              }}
            >
              <p className="font-medium">Debug reset token</p>
              <p className="mt-1" style={{ color: 'var(--cp-text)' }}>
                {debugToken}
              </p>
              <Link
                to={`/reset-password?token=${encodeURIComponent(debugToken)}`}
                className="mt-2 inline-block"
                style={{ color: 'var(--cp-accent)' }}
              >
                Continue to reset password
              </Link>
            </div>
          )}

          <button type="submit" disabled={submitting} className="cp-btn cp-btn-primary w-full py-3">
            {submitting ? 'Sending...' : 'Send reset link'}
          </button>
        </form>

        <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
          <Link to="/login" style={{ color: 'var(--cp-accent)' }}>
            Back to login
          </Link>
        </p>
      </div>
    </main>
  )
}

import Icon from '../components/Icon'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { resendVerificationRequest, verifyEmailRequest } from '../api/client'
import { useTheme } from '../context/ThemeContext'

export default function VerifyEmailPage() {
  const { theme, toggleTheme } = useTheme()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const [status, setStatus] = useState(token ? 'verifying' : 'idle')
  const [message, setMessage] = useState('')
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!token) return
    let active = true
    verifyEmailRequest(token)
      .then((res) => {
        if (!active) return
        setStatus('ok')
        setMessage(res?.message || 'Email verified. You can sign in now.')
      })
      .catch((err) => {
        if (!active) return
        setStatus('error')
        setMessage(err?.response?.data?.message || err.message || 'Verification failed')
      })
    return () => {
      active = false
    }
  }, [token])

  async function resend(e) {
    e.preventDefault()
    setBusy(true)
    setMessage('')
    try {
      const res = await resendVerificationRequest(email)
      setStatus('resent')
      setMessage(res?.data?.message || res?.message || 'Verification email sent.')
      if (res?.data?.debug_verify_url) {
        setMessage((m) => `${m} Debug link: ${res.data.debug_verify_url}`)
      }
    } catch (err) {
      setStatus('error')
      setMessage(err?.response?.data?.message || err.message || 'Could not resend')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="cp-shell flex items-center justify-center p-6">
      <div className="absolute right-4 top-4">
        <button
          type="button"
          className="cp-btn"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
      </div>

      <div className="cp-card w-full max-w-md space-y-4 p-6">
        <div className="text-center">
          <p className="text-xl font-semibold" style={{ color: 'var(--cp-accent)' }}>
            CarePilot
          </p>
          <h1 className="mt-2 text-lg font-medium">Email verification</h1>
        </div>

        {status === 'verifying' && (
          <p style={{ color: 'var(--cp-muted)' }}>Verifying your email...</p>
        )}
        {message && (
          <p
            className="rounded-lg px-3 py-2 text-sm"
            style={{
              background: status === 'ok' || status === 'resent' ? 'var(--cp-success-soft)' : 'var(--cp-danger-soft)',
              color: status === 'ok' || status === 'resent' ? 'var(--cp-text)' : 'var(--cp-danger)',
            }}
          >
            {message}
          </p>
        )}

        {(status === 'ok' || status === 'error' || status === 'idle' || status === 'resent') && (
          <form onSubmit={resend} className="space-y-3">
            <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
              Need a new link? Enter your email below.
            </p>
            <label className="block text-sm">
              Email
              <input
                className="field"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <button type="submit" className="cp-btn cp-btn-primary w-full" disabled={busy}>
              {busy ? 'Sending...' : 'Resend verification email'}
            </button>
          </form>
        )}

        <p className="text-center text-sm">
          <Link to="/login" style={{ color: 'var(--cp-accent)' }}>
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  )
}

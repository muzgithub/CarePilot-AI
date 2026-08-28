import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ResetPasswordPage() {
  const { resetPassword } = useAuth()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [token, setToken] = useState(params.get('token') || '')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')

    if (password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }
    if (password !== confirm) {
      setError('Passwords do not match')
      return
    }

    setSubmitting(true)
    try {
      const res = await resetPassword(token, password)
      setMessage(res?.message || 'Password updated')
      setTimeout(() => navigate('/login', { replace: true }), 1200)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Reset failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="cp-shell flex items-center justify-center p-6">
      <div className="cp-card w-full max-w-md space-y-4 p-8">
        <h1 className="text-2xl font-semibold">Reset password</h1>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block text-sm">
            <span style={{ color: 'var(--cp-muted)' }}>Reset token</span>
            <input
              type="text"
              value={token}
              onChange={(e) => setToken(e.target.value)}
              required
              className="mt-1 w-full rounded-xl border px-4 py-3 font-mono text-xs outline-none"
              style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-bg)' }}
            />
          </label>

          <label className="block text-sm">
            <span style={{ color: 'var(--cp-muted)' }}>New password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className="mt-1 w-full rounded-xl border px-4 py-3 outline-none"
              style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-bg)' }}
            />
          </label>

          <label className="block text-sm">
            <span style={{ color: 'var(--cp-muted)' }}>Confirm password</span>
            <input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              minLength={8}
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

          <button type="submit" disabled={submitting} className="cp-btn cp-btn-primary w-full py-3">
            {submitting ? 'Updating...' : 'Update password'}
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

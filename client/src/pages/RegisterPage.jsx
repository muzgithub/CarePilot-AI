import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { homePathForRole } from '../utils/roleHome'

export default function RegisterPage() {
  const { register, isAuthenticated, loading } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
  })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!loading && isAuthenticated) {
    return <Navigate to={homePathForRole('patient')} replace />
  }

  function update(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setErrors({})
    setSubmitting(true)
    try {
      await register({
        full_name: form.full_name,
        email: form.email,
        password: form.password,
        phone: form.phone || null,
      })
      navigate('/app/home', { replace: true })
    } catch (err) {
      setErrors(err?.response?.data?.errors || {})
      setError(err?.response?.data?.message || err.message || 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="cp-shell flex items-center justify-center p-6">
      <div className="absolute right-4 top-4">
        <button type="button" className="cp-btn" onClick={toggleTheme}>
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </div>

      <div className="cp-card w-full max-w-md space-y-4 p-6">
        <div className="text-center">
          <p className="text-xl font-semibold" style={{ color: 'var(--cp-accent)' }}>
            CarePilot
          </p>
          <h1 className="mt-2 text-lg font-medium">Create patient account</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
            Just a few details to get started
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <Field label="Your name" error={errors.full_name}>
            <input
              required
              value={form.full_name}
              onChange={(e) => update('full_name', e.target.value)}
              className="mt-1 w-full rounded-xl border px-4 py-3 outline-none"
              style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-bg)' }}
              placeholder="Full name"
            />
          </Field>
          <Field label="Email" error={errors.email}>
            <input
              required
              type="email"
              value={form.email}
              onChange={(e) => update('email', e.target.value)}
              className="mt-1 w-full rounded-xl border px-4 py-3 outline-none"
              style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-bg)' }}
              placeholder="you@email.com"
            />
          </Field>
          <Field label="Password" error={errors.password}>
            <input
              required
              type="password"
              minLength={8}
              value={form.password}
              onChange={(e) => update('password', e.target.value)}
              className="mt-1 w-full rounded-xl border px-4 py-3 outline-none"
              style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-bg)' }}
              placeholder="At least 8 characters"
            />
          </Field>
          <Field label="Phone (optional)" error={errors.phone}>
            <input
              value={form.phone}
              onChange={(e) => update('phone', e.target.value)}
              className="mt-1 w-full rounded-xl border px-4 py-3 outline-none"
              style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-bg)' }}
            />
          </Field>

          {error && (
            <p className="text-sm" style={{ color: 'var(--cp-danger)' }}>
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting} className="cp-btn cp-btn-primary w-full py-3">
            {submitting ? 'Creating…' : 'Create account'}
          </button>
        </form>

        <p className="text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
          Already have an account?{' '}
          <Link to="/login" style={{ color: 'var(--cp-accent)' }}>
            Sign in
          </Link>
        </p>
      </div>
    </main>
  )
}

function Field({ label, error, children }) {
  return (
    <label className="block text-sm">
      <span style={{ color: 'var(--cp-muted)' }}>{label}</span>
      {children}
      {error && (
        <p className="mt-1 text-xs" style={{ color: 'var(--cp-danger)' }}>
          {error}
        </p>
      )}
    </label>
  )
}

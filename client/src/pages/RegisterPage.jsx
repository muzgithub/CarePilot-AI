import Icon from '../components/Icon'
import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import AuthSidePanel from '../components/AuthSidePanel'
import CarePilotLogo from '../components/CarePilotLogo'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import { homePathForRole } from '../utils/roleHome'

export default function RegisterPage() {
  const { register, isAuthenticated, loading } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { t } = useLanguage()
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    password: '',
    phone: '',
  })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)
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
      const result = await register({
        full_name: form.full_name,
        email: form.email,
        password: form.password,
        phone: form.phone || null,
      })
      if (result?.requires_verification) {
        setDone(result)
        return
      }
      setDone({
        requires_verification: true,
        email: form.email,
        message: 'Account created. Please verify your email.',
      })
    } catch (err) {
      setErrors(err?.response?.data?.errors || {})
      setError(err?.response?.data?.message || err.message || 'Registration failed')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="cp-auth-shell">
      <AuthSidePanel subtitle="Patient registration" />

      <div className="cp-auth-panel">
        <div className="cp-auth-panel-top">
          <button
            type="button"
            className="cp-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        </div>

        <div className="cp-auth-panel-inner">
          <div className="cp-auth-mobile-logo">
            <CarePilotLogo to="/" size={36} />
          </div>

          <div className="cp-card w-full space-y-4 p-6">
            <div className="text-center md:text-left">
              <h1 className="text-xl font-bold">Create patient account</h1>
              <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
                We will email a verification link to activate your account
              </p>
              <p className="mt-2 text-sm">
                <Link to="/">{t('backToWebsite')}</Link>
              </p>
            </div>

        {done ? (
          <div className="space-y-3 text-sm">
            <p
              className="rounded-xl px-4 py-3"
              style={{ background: 'var(--cp-success-soft)', color: 'var(--cp-text)' }}
            >
              {done.message || 'Check your inbox for a verification email.'}
            </p>
            <p style={{ color: 'var(--cp-muted)' }}>
              Sent to <strong>{done.email}</strong>
            </p>
            {done.debug_verify_url && (
              <p className="break-all text-xs" style={{ color: 'var(--cp-faint)' }}>
                Debug verify link:{' '}
                <a href={done.debug_verify_url} style={{ color: 'var(--cp-accent)' }}>
                  {done.debug_verify_url}
                </a>
              </p>
            )}
            <Link to="/verify-email" className="cp-btn cp-btn-primary inline-flex w-full justify-center py-3">
              Open verification help
            </Link>
            <p className="text-center">
              <Link to="/login" style={{ color: 'var(--cp-accent)' }}>
                Back to sign in
              </Link>
            </p>
          </div>
        ) : (
          <>
            <form onSubmit={handleSubmit} className="space-y-3">
              <Field label="Your name" error={errors.full_name}>
                <input
                  required
                  value={form.full_name}
                  onChange={(e) => update('full_name', e.target.value)}
                  className="field"
                  placeholder="Full name"
                />
              </Field>
              <Field label="Email" error={errors.email}>
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => update('email', e.target.value)}
                  className="field"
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
                  className="field"
                  placeholder="At least 8 characters"
                />
              </Field>
              <Field label="Phone (optional)" error={errors.phone}>
                <input
                  value={form.phone}
                  onChange={(e) => update('phone', e.target.value)}
                  className="field"
                />
              </Field>

              {error && (
                <p className="text-sm" style={{ color: 'var(--cp-danger)' }}>
                  {error}
                </p>
              )}

              <button type="submit" disabled={submitting} className="cp-btn cp-btn-primary w-full py-3">
                {submitting ? 'Creating...' : 'Create account'}
              </button>
            </form>

            <p className="text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
              Already have an account?{' '}
              <Link to="/login" style={{ color: 'var(--cp-accent)' }}>
                Sign in
              </Link>
            </p>
          </>
        )}
          </div>
        </div>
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

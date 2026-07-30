import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { RunDemoButton } from '../components/DemoTourOverlay'
import { useAuth } from '../context/AuthContext'
import { useDemoTour } from '../context/DemoTourContext'
import { useTheme } from '../context/ThemeContext'
import { homePathForRole } from '../utils/roleHome'

export default function LoginPage() {
  const { login, isAuthenticated, loading, user } = useAuth()
  const { active: demoActive } = useDemoTour()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!loading && isAuthenticated && !demoActive) {
    return <Navigate to={homePathForRole(user?.role)} replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    try {
      const nextUser = await login(email, password)
      navigate(homePathForRole(nextUser?.role), { replace: true })
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not sign in')
    } finally {
      setSubmitting(false)
    }
  }

  function fillDemo(nextEmail) {
    setEmail(nextEmail)
    setPassword('Password@123')
    setError('')
  }

  return (
    <main className="cp-shell flex items-center justify-center p-6">
      <div className="absolute right-4 top-4">
        <button type="button" className="cp-btn" onClick={toggleTheme}>
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </div>

      <div className="w-full max-w-md space-y-6">
        <div className="text-center">
          <p className="text-2xl font-semibold" style={{ color: 'var(--cp-accent)' }}>
            CarePilot
          </p>
          <h1 className="mt-2 text-xl font-medium">Sign in</h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
            Use your email and password
          </p>
        </div>

        <form onSubmit={handleSubmit} className="cp-card space-y-4 p-6">
          <label className="block text-sm">
            <span style={{ color: 'var(--cp-muted)' }}>Email</span>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="username"
              className="mt-1 w-full rounded-xl border px-4 py-3 outline-none"
              style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-bg)' }}
              placeholder="you@email.com"
            />
          </label>

          <label className="block text-sm">
            <span style={{ color: 'var(--cp-muted)' }}>Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              autoComplete="current-password"
              className="mt-1 w-full rounded-xl border px-4 py-3 outline-none"
              style={{ borderColor: 'var(--cp-border-strong)', background: 'var(--cp-bg)' }}
              placeholder="Your password"
            />
          </label>

          {error && (
            <p className="text-sm" style={{ color: 'var(--cp-danger)' }}>
              {error}
            </p>
          )}

          <button type="submit" disabled={submitting} className="cp-btn cp-btn-primary w-full py-3">
            {submitting ? 'Signing in…' : 'Sign in'}
          </button>
        </form>

        <div className="space-y-2 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
          <p>
            New patient?{' '}
            <Link to="/register" style={{ color: 'var(--cp-accent)' }}>
              Create account
            </Link>
          </p>
          <p>
            <Link to="/forgot-password">Forgot password?</Link>
          </p>
        </div>

        <div className="cp-card p-4 text-sm">
          <p className="mb-2 font-medium">Try a demo account</p>
          <div className="flex flex-wrap gap-2">
            {[
              ['Patient', 'patient@carepilot.local'],
              ['Doctor', 'doctor@carepilot.local'],
              ['Medical', 'medical@carepilot.local'],
              ['Admin', 'admin@carepilot.local'],
            ].map(([label, demoEmail]) => (
              <button key={demoEmail} type="button" className="cp-btn" onClick={() => fillDemo(demoEmail)}>
                {label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs" style={{ color: 'var(--cp-faint)' }}>
            Password fills as Password@123
          </p>
          <div className="mt-3">
            <RunDemoButton />
          </div>
        </div>
      </div>
    </main>
  )
}

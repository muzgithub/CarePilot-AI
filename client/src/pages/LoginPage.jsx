import Icon from '../components/Icon'
﻿import { useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import AuthSidePanel from '../components/AuthSidePanel'
import CarePilotLogo from '../components/CarePilotLogo'
import { RunDemoButton } from '../components/DemoTourOverlay'
import { useAuth } from '../context/AuthContext'
import { useDemoTour } from '../context/DemoTourContext'
import { LanguageSelect, useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import { homePathForRole } from '../utils/roleHome'

export default function LoginPage() {
  const { login, isAuthenticated, loading, user } = useAuth()
  const { active: demoActive } = useDemoTour()
  const { theme, toggleTheme } = useTheme()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [unverifiedEmail, setUnverifiedEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)

  if (!loading && isAuthenticated && !demoActive) {
    return <Navigate to={homePathForRole(user?.role)} replace />
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setUnverifiedEmail('')
    setSubmitting(true)
    try {
      const nextUser = await login(email, password)
      navigate(homePathForRole(nextUser?.role), { replace: true })
    } catch (err) {
      const data = err?.response?.data
      if (data?.errors?.email_unverified) {
        setUnverifiedEmail(data?.errors?.email || email)
      }
      setError(data?.message || err.message || 'Could not sign in')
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
    <main className="cp-auth-shell">
      <AuthSidePanel subtitle="Smart hospital ERP" />

      <div className="cp-auth-panel">
        <div className="cp-auth-panel-top">
          <LanguageSelect />
          <button
            type="button"
            className="cp-btn"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? t('lightMode') : t('darkMode')}
            title={theme === 'dark' ? t('lightMode') : t('darkMode')}
          >
            <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
          </button>
        </div>

        <div className="cp-auth-panel-inner">
          <div className="cp-auth-mobile-logo">
            <CarePilotLogo to="/" size={36} />
          </div>

          <div className="cp-auth-form-head">
            <p className="cp-public-kicker">Secure sign in</p>
            <h1 className="text-2xl font-bold">{t('signIn')}</h1>
            <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
              Secure hospital portal access
            </p>
            <p className="mt-2 text-sm">
              <Link to="/">{t('backToWebsite')}</Link>
            </p>
          </div>

          <form onSubmit={handleSubmit} className="cp-card cp-erp-form-card space-y-4 p-6">
            <label className="block text-sm">
              <span style={{ color: 'var(--cp-muted)' }}>{t('email')}</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="username"
                className="field-input mt-1 w-full"
                placeholder="you@email.com"
              />
            </label>

            <label className="block text-sm">
              <span style={{ color: 'var(--cp-muted)' }}>{t('password')}</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                className="field-input mt-1 w-full"
                placeholder="Your password"
              />
            </label>

            {error && (
              <p className="text-sm" style={{ color: 'var(--cp-danger)' }}>
                {error}
              </p>
            )}
            {unverifiedEmail && (
              <p className="text-sm" style={{ color: 'var(--cp-muted)' }}>
                Verify your inbox, or{' '}
                <Link to="/verify-email" style={{ color: 'var(--cp-accent)' }}>
                  resend the verification email
                </Link>
                .
              </p>
            )}

            <button type="submit" disabled={submitting} className="cp-btn cp-btn-primary w-full py-3">
              {submitting ? t('loading') : t('signIn')}
            </button>
          </form>

          <div className="space-y-2 text-sm" style={{ color: 'var(--cp-muted)' }}>
            <p>
              <Link to="/register" style={{ color: 'var(--cp-accent)' }}>
                {t('newPatient')}
              </Link>
            </p>
            <p>
              <Link to="/forgot-password">{t('forgotPassword')}</Link>
            </p>
          </div>

          <div className="cp-card cp-erp-form-card p-4 text-sm">
            <p className="mb-2 font-medium">Try a demo account</p>
            <div className="flex flex-wrap gap-2">
              {[
                ['Patient', 'patient@carepilot.local'],
                ['Doctor', 'doctor@carepilot.local'],
                ['Medical', 'medical@carepilot.local'],
                ['Admin', 'muzafarahmed840@gmail.com'],
                ['Demo Admin', 'admin@carepilot.local'],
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

          <div className="cp-card cp-erp-form-card p-4 text-sm">
            <p className="mb-1 font-medium">Demo &amp; Role Guides</p>
            <p className="mb-3 text-xs" style={{ color: 'var(--cp-muted)' }}>
              View the complete application flow or open a separate guide for each role:
            </p>
            <div className="flex flex-wrap gap-2">
              {[
                ['Complete Flow (All Roles)', '/demo-guides/all'],
                ['Patient Guide', '/demo-guides/patient'],
                ['Doctor Guide', '/demo-guides/doctor'],
                ['Medical Guide', '/demo-guides/medical'],
                ['Admin Guide', '/demo-guides/admin'],
              ].map(([label, to]) => (
                <Link key={to} to={to} className="cp-btn text-xs">
                  {label}
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </main>
  )
}

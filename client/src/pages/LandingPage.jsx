import { Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { homePathForRole } from '../utils/roleHome'

export default function LandingPage() {
  const { user, isAuthenticated, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()

  return (
    <main className="cp-shell flex flex-col items-center justify-center px-6 text-center">
      <div className="absolute right-4 top-4">
        <button type="button" className="cp-btn" onClick={toggleTheme}>
          {theme === 'dark' ? 'Light' : 'Dark'}
        </button>
      </div>

      <p className="text-4xl font-semibold tracking-tight" style={{ color: 'var(--cp-accent)' }}>
        CarePilot
      </p>
      <p className="mt-3 max-w-lg" style={{ color: 'var(--cp-muted)' }}>
        AI care navigation — voice symptoms, Care Agent routing, doctor visit, medical desk, and
        payments. Never a disease diagnosis.
      </p>

      <div className="mt-8 flex flex-wrap justify-center gap-3">
        {isAuthenticated ? (
          <>
            <Link to={homePathForRole(user?.role)} className="cp-btn cp-btn-primary px-6 py-3">
              Continue
            </Link>
            <button type="button" className="cp-btn px-6 py-3" onClick={() => logout()}>
              Log out
            </button>
          </>
        ) : (
          <>
            <Link to="/login" className="cp-btn cp-btn-primary px-6 py-3">
              Sign in
            </Link>
            <Link to="/register" className="cp-btn px-6 py-3">
              I am a new patient
            </Link>
          </>
        )}
      </div>

      <p className="mt-12 max-w-sm text-xs" style={{ color: 'var(--cp-faint)' }}>
        Not a medical diagnosis. Always consult a licensed healthcare professional.
      </p>
    </main>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { moreNavForRole, primaryNavForRole } from '../utils/roleHome'
import { RunDemoButton } from './DemoTourOverlay'

export default function AppLayout() {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const [moreOpen, setMoreOpen] = useState(false)
  const moreRef = useRef(null)

  const primary = primaryNavForRole(user?.role)
  const more = moreNavForRole(user?.role)

  useEffect(() => {
    function onDocClick(e) {
      if (moreRef.current && !moreRef.current.contains(e.target)) {
        setMoreOpen(false)
      }
    }
    document.addEventListener('click', onDocClick)
    return () => document.removeEventListener('click', onDocClick)
  }, [])

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  return (
    <div className="cp-shell">
      <header className="cp-header">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:px-6">
          <Link to="/app" className="text-lg font-semibold" style={{ color: 'var(--cp-accent)' }}>
            CarePilot
          </Link>

          <nav className="flex flex-1 flex-wrap items-center gap-2">
            {primary.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) => `cp-nav-pill${isActive ? ' is-active' : ''}`}
              >
                {item.label}
              </NavLink>
            ))}

            <div className="relative" ref={moreRef}>
              <button type="button" className="cp-nav-pill" onClick={() => setMoreOpen((v) => !v)}>
                More
              </button>
              {moreOpen && (
                <div className="cp-menu">
                  {more.map((item) => (
                    <Link key={item.to} to={item.to} onClick={() => setMoreOpen(false)}>
                      {item.label}
                    </Link>
                  ))}
                </div>
              )}
            </div>
          </nav>

          <div className="flex items-center gap-2 text-sm">
            <RunDemoButton />
            <span style={{ color: 'var(--cp-muted)' }}>
              {user?.full_name}{' '}
              <span style={{ color: 'var(--cp-accent)', textTransform: 'capitalize' }}>({user?.role})</span>
            </span>
            <button type="button" className="cp-btn" onClick={toggleTheme}>
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <button type="button" className="cp-btn" onClick={handleLogout}>
              Log out
            </button>
          </div>
        </div>
      </header>

      <Outlet />
    </div>
  )
}

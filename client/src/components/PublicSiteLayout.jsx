import Icon from './Icon'
import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { LanguageSelect, useLanguage } from '../context/LanguageContext'
import { useTheme } from '../context/ThemeContext'
import { useHospitalSiteContent } from '../hooks/useHospitalSiteContent'
import { homePathForRole } from '../utils/roleHome'
import CarePilotLogo from './CarePilotLogo'
import { RunDemoButton } from './DemoTourOverlay'
import FloatingAssistantChat from './FloatingAssistantChat'

export default function PublicSiteLayout() {
  const { user, isAuthenticated, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { t } = useLanguage()
  const { content: c } = useHospitalSiteContent()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)

  const navLinks = [
    { to: '/', label: c.nav.home, end: true },
    { to: '/about', label: c.nav.about },
    { to: '/services', label: c.nav.services },
    { to: '/doctors', label: c.nav.doctors || 'Doctors' },
    { to: '/book', label: c.nav.guestBook || 'Book visit' },
    { to: '/contact', label: c.nav.contact },
  ]

  useEffect(() => {
    setMenuOpen(false)
  }, [location.pathname])

  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [menuOpen])

  return (
    <div className="cp-shell flex min-h-screen flex-col">
      <div className="cp-public-emergency">
        <div className="cp-public-container cp-public-emergency-inner">
          <span className="cp-public-emergency-item">
            <strong>{c.emergency.label}:</strong> {c.emergency.phone}
          </span>
          <span className="cp-public-emergency-item">{c.emergency.opdHours}</span>
        </div>
      </div>

      <header className="cp-public-header">
        <div className="cp-public-container cp-public-header-inner">
          <CarePilotLogo
            to="/"
            size={36}
            subtitle={c.shared.brandSubtitle}
            className="cp-public-brand-logo"
            onClick={() => setMenuOpen(false)}
          />

          <nav className="cp-public-nav" aria-label="Main">
            {navLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.end}
                className={({ isActive }) => `cp-public-nav-link${isActive ? ' is-active' : ''}`}
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="cp-public-header-actions">
            <div className="cp-public-header-utilities">
              <RunDemoButton variant="secondary" className="cp-public-demo-btn" />
              <LanguageSelect className="cp-public-lang-select" />
              <button
                type="button"
                className="cp-btn cp-public-icon-btn"
                onClick={toggleTheme}
                aria-label={theme === 'dark' ? t('lightMode') : t('darkMode')}
                title={theme === 'dark' ? t('lightMode') : t('darkMode')}
              >
                <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
              </button>
            </div>

            <div className="cp-public-header-auth">
              {isAuthenticated ? (
                <>
                  <Link to={homePathForRole(user?.role)} className="cp-btn cp-btn-primary">
                    {c.nav.portal}
                  </Link>
                  <button type="button" className="cp-btn" onClick={() => logout()}>
                    {c.nav.logOut}
                  </button>
                </>
              ) : (
                <>
                  <Link to="/login" className="cp-btn">
                    {c.nav.signIn}
                  </Link>
                  <Link to="/register" className="cp-btn cp-btn-primary">
                    {c.nav.bookCare}
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              className="cp-btn cp-public-menu-btn"
              aria-expanded={menuOpen}
              aria-label={c.nav.toggleMenu}
              onClick={() => setMenuOpen((open) => !open)}
            >
              <Icon name={menuOpen ? 'close' : 'menu'} />
            </button>
          </div>
        </div>

        {menuOpen ? (
          <>
            <button
              type="button"
              className="cp-public-overlay"
              aria-label={t('close')}
              onClick={() => setMenuOpen(false)}
            />
            <nav className="cp-public-mobile-drawer" aria-label="Mobile">
              {navLinks.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={({ isActive }) => `cp-public-nav-link${isActive ? ' is-active' : ''}`}
                  onClick={() => setMenuOpen(false)}
                >
                  {link.label}
                </NavLink>
              ))}
              <div className="cp-public-mobile-auth">
                <RunDemoButton variant="secondary" className="w-full" />
                {isAuthenticated ? (
                  <>
                    <Link
                      to={homePathForRole(user?.role)}
                      className="cp-btn cp-btn-primary w-full"
                      onClick={() => setMenuOpen(false)}
                    >
                      {c.nav.portal}
                    </Link>
                    <button type="button" className="cp-btn w-full" onClick={() => logout()}>
                      {c.nav.logOut}
                    </button>
                  </>
                ) : (
                  <>
                    <Link to="/register" className="cp-btn cp-btn-primary w-full" onClick={() => setMenuOpen(false)}>
                      {c.nav.bookCare}
                    </Link>
                    <Link to="/login" className="cp-btn w-full" onClick={() => setMenuOpen(false)}>
                      {c.nav.signIn}
                    </Link>
                  </>
                )}
              </div>
            </nav>
          </>
        ) : null}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      <footer className="cp-public-footer">
        <div className="cp-public-container cp-public-footer-grid">
          <div className="cp-public-footer-brand">
            <CarePilotLogo to="/" size={32} subtitle={c.shared.brandSubtitle} />
            <p className="mt-3 max-w-md text-sm leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
              {c.footer.description}
            </p>
          </div>
          <div>
            <p className="cp-public-footer-title">{c.footer.quickLinks}</p>
            <ul className="cp-public-footer-links">
              {navLinks.map((link) => (
                <li key={link.to}>
                  <Link to={link.to}>{link.label}</Link>
                </li>
              ))}
              <li>
                <Link to="/login">{c.footer.patientPortal}</Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="cp-public-footer-title">{c.footer.contact}</p>
            <ul className="cp-public-footer-links">
              <li>{c.contactInfo.phone}</li>
              <li>{c.contactInfo.email}</li>
              <li>{c.contactInfo.address}</li>
            </ul>
          </div>
        </div>
        <div className="cp-public-footer-bottom">
          <div className="cp-public-container py-4 text-center text-xs" style={{ color: 'var(--cp-faint)' }}>
            <p>© {new Date().getFullYear()} {c.footer.brand}. {c.footer.disclaimer}</p>
            <p className="mt-1">{c.footer.developedBy}</p>
          </div>
        </div>
      </footer>

      <FloatingAssistantChat allowGuest />
    </div>
  )
}

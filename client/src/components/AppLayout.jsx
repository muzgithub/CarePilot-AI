import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { useTheme } from '../context/ThemeContext'
import { LanguageSelect, translateNavLabel, useLanguage } from '../context/LanguageContext'
import { moreNavForRole, primaryNavForRole } from '../utils/roleHome'
import FloatingAssistantChat from './FloatingAssistantChat'
import NextStepBanner from './NextStepBanner'
import CarePilotLogo from './CarePilotLogo'
import { RunDemoButton } from './DemoTourOverlay'
import NotificationBell from './NotificationBell'
import { DEVELOPER_CREDIT } from '../lib/credits'
import Icon, { Avatar, iconForRoute } from './Icon'
import CommandPalette from './CommandPalette'

const SIDEBAR_COLLAPSED_KEY = 'cp-sidebar-collapsed'

const NAV_ICONS = {
  Home: 'home',
  'Today board': 'dashboard',
  'Quick actions': 'bolt',
  'Order medicines': 'cart',
  'Find a doctor': 'search',
}

const NAV_GROUPS = {
  en: { main: 'Main', care: 'Care', operations: 'Operations', insights: 'Insights' },
  hi: { main: 'मुख्य', care: 'देखभाल', operations: 'संचालन', insights: 'विश्लेषण' },
  ta: { main: 'முதன்மை', care: 'பராமரிப்பு', operations: 'செயல்பாடுகள்', insights: 'பகுப்பாய்வு' },
}

const GROUP_BY_ROUTE = {
  '/app/health-interviews': 'care',
  '/app/journey': 'care',
  '/app/doctor-dashboard': 'care',
  '/app/reports': 'care',
  '/app/doctors': 'care',
  '/app/pharmacy': 'operations',
  '/app/prescriptions': 'operations',
  '/app/contact-enquiries': 'operations',
  '/app/guest-bookings': 'operations',
  '/app/follow-ups': 'operations',
  '/app/notifications': 'operations',
  '/app/analytics': 'insights',
  '/app/ai-lab': 'insights',
  '/app/integration': 'insights',
}

function groupNav(items) {
  const groups = { care: [], operations: [], insights: [], more: [] }
  for (const item of items) groups[GROUP_BY_ROUTE[item.to] || 'more'].push(item)
  return Object.entries(groups).filter(([, list]) => list.length)
}

function CollapseToggle({ collapsed, onClick }) {
  return (
    <button
      type="button"
      className="cp-sidebar-collapse-btn"
      onClick={onClick}
      aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden="true">
        {collapsed ? (
          <path d="M9 6l6 6-6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        ) : (
          <path d="M15 6l-6 6 6 6" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        )}
      </svg>
    </button>
  )
}

function SidebarNav({ items, t, onNavigate, sectionLabel, collapsed }) {
  if (!items.length) return null
  return (
    <div className="cp-sidebar-section">
      {sectionLabel && !collapsed ? <p className="cp-sidebar-section-label">{sectionLabel}</p> : null}
      {items.map((item) => (
        <NavLink
          key={`${item.to}-${item.label}`}
          to={item.to}
          end={item.to === '/app/home' || item.to === '/app/doctor-dashboard' || item.to === '/app/pharmacy'}
          className={({ isActive }) => `cp-sidebar-link${isActive ? ' is-active' : ''}`}
          onClick={onNavigate}
          title={collapsed ? translateNavLabel(item.label, t) : undefined}
        >
          <span className="cp-sidebar-icon" aria-hidden="true">
            <Icon name={NAV_ICONS[item.label] || iconForRoute(item.to)} />
          </span>
          <span className="cp-sidebar-label">{translateNavLabel(item.label, t)}</span>
        </NavLink>
      ))}
    </div>
  )
}

export default function AppLayout() {
  const { user, logout } = useAuth()
  const { theme, toggleTheme } = useTheme()
  const { t, lang } = useLanguage()
  const groupLabels = NAV_GROUPS[lang] || NAV_GROUPS.en
  const navigate = useNavigate()
  const location = useLocation()
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === '1'
    } catch {
      return false
    }
  })

  const primary = primaryNavForRole(user?.role)
  const more = moreNavForRole(user?.role)
  const canChangePassword = ['doctor', 'patient'].includes(user?.role)

  useEffect(() => {
    setSidebarOpen(false)
  }, [location.pathname])

  useEffect(() => {
    try {
      localStorage.setItem(SIDEBAR_COLLAPSED_KEY, collapsed ? '1' : '0')
    } catch {
      /* ignore */
    }
  }, [collapsed])

  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [sidebarOpen])

  async function handleLogout() {
    await logout()
    navigate('/login', { replace: true })
  }

  function closeSidebar() {
    setSidebarOpen(false)
  }

  function toggleCollapse() {
    setCollapsed((v) => !v)
  }

  const sidebarContent = (isMobile = false) => (
    <>
      <div className="cp-sidebar-head">
        <CarePilotLogo
          to="/app"
          size={collapsed && !isMobile ? 34 : 34}
          subtitle={collapsed && !isMobile ? undefined : 'Care ERP'}
          showText={!collapsed || isMobile}
          className="cp-app-brand"
          onClick={closeSidebar}
        />
        {!isMobile && !collapsed ? <CollapseToggle collapsed={collapsed} onClick={toggleCollapse} /> : null}
      </div>

      <nav className="cp-sidebar-nav" aria-label="App navigation">
        <SidebarNav
          items={primary}
          t={t}
          onNavigate={closeSidebar}
          sectionLabel={groupLabels.main}
          collapsed={collapsed && !isMobile}
        />
        {groupNav(more).map(([group, items]) => (
          <SidebarNav
            key={group}
            items={items}
            t={t}
            onNavigate={closeSidebar}
            sectionLabel={groupLabels[group] || t('more')}
            collapsed={collapsed && !isMobile}
          />
        ))}
      </nav>

      <div className="cp-sidebar-tools">
        <RunDemoButton variant="secondary" className="w-full" />
        <LanguageSelect className="w-full cp-sidebar-lang" />
      </div>

      <div className="cp-sidebar-foot">
        {!collapsed || isMobile ? (
          <>
            <div className="cp-sidebar-profile">
              <Avatar name={user?.full_name} />
              <span className="cp-sidebar-user" title={`${user?.full_name} (${user?.role})`}>
                <span className="cp-sidebar-user-name">{user?.full_name}</span>
                <span className="cp-sidebar-user-role">{user?.role}</span>
              </span>
            </div>
            {canChangePassword ? (
              <Link to="/app/change-password" className="cp-sidebar-foot-link" onClick={closeSidebar}>
                <Icon name="lock" size={14} />
                {t('changePassword')}
              </Link>
            ) : null}
            <Link to="/" className="cp-sidebar-foot-link" onClick={closeSidebar}>
              <Icon name="arrowLeft" size={14} />
              {t('backToWebsite').replace(/^←\s*/, '')}
            </Link>
            <p className="cp-sidebar-developer">{DEVELOPER_CREDIT}</p>
          </>
        ) : null}
        {!isMobile && collapsed ? <CollapseToggle collapsed={collapsed} onClick={toggleCollapse} /> : null}
        {!isMobile && collapsed && canChangePassword ? (
          <Link
            to="/app/change-password"
            className="cp-btn cp-sidebar-logout w-full"
            title={t('changePassword')}
            aria-label={t('changePassword')}
          >
            <Icon name="lock" size={16} />
          </Link>
        ) : null}
        <button type="button" className="cp-btn cp-sidebar-logout w-full" onClick={handleLogout} title={t('logOut')} aria-label={t('logOut')}>
          <Icon name="logout" size={16} />
          {collapsed && !isMobile ? null : t('logOut')}
        </button>
      </div>
    </>
  )

  return (
    <div className={`cp-app-shell${collapsed ? ' is-sidebar-collapsed' : ''}`}>
      <aside className="cp-app-sidebar cp-app-sidebar-desktop" aria-label="Sidebar">
        {sidebarContent(false)}
      </aside>

      {sidebarOpen ? (
        <>
          <button type="button" className="cp-app-overlay" aria-label={t('close')} onClick={closeSidebar} />
          <aside className="cp-app-sidebar cp-app-sidebar-mobile is-open" aria-label="Mobile navigation">
            {sidebarContent(true)}
          </aside>
        </>
      ) : null}

      <div className="cp-app-body">
        <header className="cp-app-topbar cp-erp-topbar">
          <div className="cp-app-topbar-start">
            <button
              type="button"
              className="cp-btn cp-app-menu-btn"
              aria-expanded={sidebarOpen}
              aria-label="Toggle navigation"
              onClick={() => setSidebarOpen((open) => !open)}
            >
              <Icon name={sidebarOpen ? 'close' : 'menu'} />
            </button>
            <CarePilotLogo to="/app" size={28} showText={false} className="cp-app-topbar-logo" />
            <CommandPalette role={user?.role} />
            <div className="cp-erp-topbar-meta">
              <span className="cp-erp-module-badge">CarePilot ERP</span>
            </div>
          </div>

          <div className="cp-app-topbar-actions">
            <RunDemoButton />
            <NotificationBell />
            <LanguageSelect />
            <button
              type="button"
              className="cp-btn cp-app-icon-btn"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? t('lightMode') : t('darkMode')}
              title={theme === 'dark' ? t('lightMode') : t('darkMode')}
            >
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
            </button>
            <span className="cp-user-chip cp-app-topbar-user" title={`${user?.full_name} (${user?.role})`}>
              <span className="cp-user-name">{user?.full_name}</span>
              <span className="cp-user-role">({user?.role})</span>
            </span>
            <button type="button" className="cp-btn cp-app-topbar-logout" onClick={handleLogout}>
              {t('logOut')}
            </button>
          </div>
        </header>

        <div id="main-content" className="cp-app-main cp-erp-main">
          {user?.email?.toLowerCase().endsWith('@carepilot.local') ? (
            <div
              role="status"
              className="mb-4 rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200"
            >
              <strong>Demo mode (read-only):</strong> You can explore all screens and data, but
              creating, editing, or deleting records is disabled for demo accounts.
            </div>
          ) : null}
          <NextStepBanner />
          <Outlet />
        </div>
      </div>

      <FloatingAssistantChat />
    </div>
  )
}

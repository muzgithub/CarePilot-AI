import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppPageShell, { ErpKpiCard } from '../components/AppPageShell'
import GlassLoader from '../components/GlassLoader'
import { RunDemoButton } from '../components/DemoTourOverlay'
import CareProgressBar from '../components/CareProgressBar'
import Icon, { Avatar, iconForRoute } from '../components/Icon'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import {
  completeFollowUp,
  fetchAdminTodayBoard,
  fetchAnalytics,
  fetchAppointments,
  fetchFollowUps,
  fetchNextStep,
} from '../api/client'
import { formatINR } from '../lib/currency'
import { homeCardsForRole } from '../utils/roleHome'
import { DEVELOPER_CREDIT } from '../lib/credits'

const toDate = (value) => new Date(typeof value === 'string' ? value.replace(' ', 'T') : value)
const timeOf = (value) => toDate(value).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })

function whenOf(value) {
  const d = toDate(value)
  if (Number.isNaN(d.getTime())) return String(value || '')
  return d.toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function doctorLabel(name) {
  if (!name) return ''
  return /^dr\.?\s/i.test(name) ? name : `Dr. ${name}`
}

function PanelHead({ title, hint, to, linkLabel }) {
  return (
    <div className="cp-panel-head">
      <div>
        <h3 className="cp-panel-title">{title}</h3>
        {hint ? <p className="cp-panel-hint">{hint}</p> : null}
      </div>
      {to ? (
        <Link to={to} className="cp-panel-link">
          {linkLabel}
        </Link>
      ) : null}
    </div>
  )
}

function QueuePanel({ items, showDoctor, linkTo }) {
  const { t } = useLanguage()
  return (
    <div className="cp-home-card">
      <PanelHead title={t('waitingQueue')} to={linkTo} linkLabel="Open visits calendar →" />
      <ul className="cp-row-list">
        {items.map((q) => (
          <li key={q.id} className="cp-row">
            <span className="cp-row-time">{timeOf(q.scheduled_at)}</span>
            <Avatar name={q.patient_name} />
            <div className="cp-row-main">
              <p className="cp-row-title">{q.patient_name}</p>
              <p className="cp-row-sub">
                {[q.appointment_number, q.patient_code, q.department].filter(Boolean).join(' · ')}
              </p>
            </div>
            {showDoctor ? <span className="cp-row-meta">{q.doctor_name}</span> : null}
          </li>
        ))}
      </ul>
    </div>
  )
}

function StockPanel({ items }) {
  const { t } = useLanguage()
  return (
    <div className="cp-home-card">
      <PanelHead title={t('lowStock')} to="/app/pharmacy" linkLabel="Pharmacy →" />
      <ul className="cp-row-list">
        {items.map((m) => {
          const reorder = Number(m.reorder_level || 0)
          const stock = Number(m.stock_qty || 0)
          const pct = reorder > 0 ? Math.min(100, Math.max(0, (stock / reorder) * 100)) : 0
          return (
            <li key={m.id} className="cp-row cp-row-stack">
              <div className="cp-stock-line">
                <span className="cp-row-title">
                  {m.name} {m.strength || ''}
                </span>
                <span className="cp-row-sub">
                  {m.stock_qty} (reorder {m.reorder_level})
                </span>
              </div>
              <div className="cp-meter" aria-hidden="true">
                <span style={{ width: `${pct}%` }} />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

function TrendChart({ visits, revenue }) {
  const W = 640
  const H = 200
  const P = 12
  const toPoints = (values) => {
    const max = Math.max(1, ...values)
    return values.map((v, i) => [
      P + (i * (W - 2 * P)) / Math.max(1, values.length - 1),
      H - P - (v / max) * (H - 2 * P),
    ])
  }
  const path = (pts) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  const a = toPoints(visits.map((d) => Number(d.count || 0)))
  const b = toPoints(revenue.map((d) => Number(d.amount || 0)))
  const ticks = [0, Math.floor((visits.length - 1) / 2), visits.length - 1]

  return (
    <div className="cp-trend">
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" role="img" aria-label="Visits and revenue trend">
        <defs>
          <linearGradient id="cp-home-trend" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="var(--cp-accent)" stopOpacity="0.22" />
            <stop offset="1" stopColor="var(--cp-accent)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 1, 2, 3].map((i) => {
          const y = P + (i * (H - 2 * P)) / 3
          return <line key={i} x1={P} x2={W - P} y1={y} y2={y} stroke="var(--cp-border)" />
        })}
        <path d={`${path(a)} L${W - P} ${H - P} L${P} ${H - P}Z`} fill="url(#cp-home-trend)" />
        <path d={path(a)} fill="none" stroke="var(--cp-accent)" strokeWidth="2.5" vectorEffect="non-scaling-stroke" />
        {b.length ? (
          <path
            d={path(b)}
            fill="none"
            stroke="var(--cp-accent-2)"
            strokeWidth="2"
            strokeDasharray="5 5"
            vectorEffect="non-scaling-stroke"
          />
        ) : null}
      </svg>
      <div className="cp-trend-axis">
        {ticks.map((i) => (
          <span key={i}>{visits[i]?.label}</span>
        ))}
      </div>
    </div>
  )
}

function AdminTodayBoard() {
  const { t } = useLanguage()
  const [board, setBoard] = useState(null)
  const [nextTo, setNextTo] = useState(null)
  const [error, setError] = useState('')
  const [charts, setCharts] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([
      fetchAdminTodayBoard(),
      fetchNextStep(undefined, '/app/home'),
    ])
      .then(([boardRes, stepRes]) => {
        if (!active) return
        setBoard(boardRes?.data ?? null)
        setNextTo(stepRes?.data?.next_step?.to || null)
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.message || err.message || 'Failed to load today board')
      })
    fetchAnalytics({ days: 14 })
      .then((res) => {
        if (active) setCharts(res?.data?.charts || null)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  if (error) return <p className="mb-6 text-sm text-red-400">{error}</p>
  if (!board) return <GlassLoader variant="list" label="Loading today board…" />

  const c = board.cards || {}

  const stats = [
    {
      label: t('pendingFees'),
      value: `${c.pending_fees || 0}`,
      hint: formatINR(c.pending_fee_amount || 0, { decimals: 0 }),
      to: '/app/payments',
      icon: 'card',
      tone: 'warn',
    },
    { label: t('lowStock'), value: String(c.low_stock_count || 0), to: '/app/pharmacy', icon: 'box', tone: 'bad' },
    { label: t('unread'), value: String(c.unread_messages || 0), to: '/app/notifications', icon: 'bell', tone: 'info' },
    { label: 'Today visits', value: String(c.today_visits || 0), to: '/app/appointments', icon: 'calendar', tone: 'accent' },
    { label: 'Ready to Give', value: String(c.ready_to_give || 0), to: '/app/pharmacy', icon: 'pill', tone: 'ok' },
    {
      label: 'Contact enquiries',
      value: String(c.new_contact_enquiries || 0),
      to: '/app/contact-enquiries',
      icon: 'mail',
      tone: 'info',
    },
    {
      label: 'Guest bookings',
      value: String(c.new_guest_bookings || 0),
      to: '/app/guest-bookings',
      icon: 'calendarPlus',
      tone: 'warn',
    },
  ]

  const queue = board.waiting_queue || []
  const stock = board.low_stock || []
  const visits = charts?.appointments_by_day || []
  const revenue = charts?.revenue_by_day || []
  const totalVisits = visits.reduce((s, d) => s + Number(d.count || 0), 0)
  const totalRevenue = revenue.reduce((s, d) => s + Number(d.amount || 0), 0)
  const trend =
    visits.length > 1 ? (
      <div className="cp-home-card">
        <PanelHead title="Visits and revenue" hint="Last 14 days" to="/app/analytics" linkLabel="Analytics →" />
        <div className="cp-trend-legend">
          <span>
            <i style={{ background: 'var(--cp-accent)' }} />
            Visits <b>{totalVisits}</b>
          </span>
          <span>
            <i style={{ background: 'var(--cp-accent-2)' }} />
            Revenue <b>{formatINR(totalRevenue, { decimals: 0 })}</b>
          </span>
        </div>
        {totalVisits || totalRevenue ? (
          <TrendChart visits={visits} revenue={revenue} />
        ) : (
          <div className="cp-trend-empty">
            <Icon name="chart" size={22} />
            <p>No visits or payments recorded in the last 14 days.</p>
          </div>
        )}
      </div>
    ) : null

  return (
    <section className="cp-home-board">
      <h2 className="cp-erp-panel-title">{t('todayBoard')}</h2>
      <div className="cp-erp-kpi-grid">
        {stats.map((item) => (
          <ErpKpiCard
            key={item.label}
            {...item}
            className={nextTo && item.to === nextTo ? 'ring-2 ring-[var(--cp-accent)]' : ''}
          />
        ))}
      </div>

      <div className={`cp-home-split${trend && (queue.length || stock.length) ? '' : ' is-single'}`}>
        {trend}
        {queue.length > 0 && <QueuePanel items={queue} showDoctor linkTo="/app/appointments" />}
        {stock.length > 0 && <StockPanel items={stock} />}
      </div>
    </section>
  )
}

function StaffTodayBoard() {
  const { t } = useLanguage()
  const [board, setBoard] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetchAdminTodayBoard()
      .then((res) => {
        if (active) setBoard(res?.data ?? null)
      })
      .catch((err) => {
        if (active) setError(err?.response?.data?.message || err.message)
      })
    return () => {
      active = false
    }
  }, [])

  if (error) return <p className="mb-6 text-sm text-red-400">{error}</p>
  if (!board) return <GlassLoader variant="list" label="Loading today board…" />

  const c = board.cards || {}
  const isMedical = board.role === 'medical'

  const stats = isMedical
    ? [
        { label: t('pendingFees'), value: String(c.pending_fees || 0), hint: formatINR(c.pending_fee_amount || 0, { decimals: 0 }), to: '/app/payments', icon: 'card', tone: 'warn' },
        { label: 'Ready to give', value: String(c.ready_to_give || 0), to: '/app/pharmacy', icon: 'pill', tone: 'ok' },
        { label: t('lowStock'), value: String(c.low_stock_count || 0), to: '/app/pharmacy', icon: 'box', tone: 'bad' },
        { label: 'Today visits', value: String(c.today_visits || 0), to: '/app/appointments', icon: 'calendar', tone: 'info' },
      ]
    : [
        { label: 'Today visits', value: String(c.today_visits || 0), to: '/app/appointments', icon: 'calendar', tone: 'info' },
        { label: t('pendingFees'), value: String(c.pending_fees || 0), hint: formatINR(c.pending_fee_amount || 0, { decimals: 0 }), to: '/app/payments', icon: 'card', tone: 'warn' },
        { label: 'Issued Rx', value: String(c.ready_to_give || 0), to: '/app/prescriptions?status=issued', icon: 'pill', tone: 'ok' },
        { label: t('unread'), value: String(c.unread_messages || 0), to: '/app/notifications', icon: 'bell', tone: 'accent' },
      ]

  const queue = board.waiting_queue || []
  const orders = board.pharmacy_queue || []

  return (
    <section className="cp-home-board">
      <h2 className="cp-erp-panel-title">{t('todayBoard')}</h2>
      <div className="cp-erp-kpi-grid">
        {stats.map((item) => (
          <ErpKpiCard key={item.label} {...item} />
        ))}
      </div>
      {queue.length > 0 && <QueuePanel items={queue} />}
      {orders.length > 0 && (
        <div className="cp-home-card">
          <PanelHead title="Pharmacy queue" to="/app/pharmacy" linkLabel="Pharmacy →" />
          <ul className="cp-row-list">
            {orders.map((o) => (
              <li key={o.id} className="cp-row">
                <Avatar name={o.patient_name} />
                <div className="cp-row-main">
                  <p className="cp-row-title">{o.patient_name}</p>
                  <p className="cp-row-sub">{o.order_number}</p>
                </div>
                <span className="cp-amount">{formatINR(o.total_amount || 0)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

function PatientNextVisit() {
  const [visit, setVisit] = useState(undefined)

  useEffect(() => {
    let active = true
    fetchAppointments({ page: 1, perPage: 50, status: 'scheduled' })
      .then((res) => {
        if (!active) return
        const now = Date.now()
        const upcoming = (res?.data?.items || [])
          .filter((a) => a.status === 'scheduled' && toDate(a.scheduled_at).getTime() >= now)
          .sort((a, b) => toDate(a.scheduled_at) - toDate(b.scheduled_at))
        setVisit(upcoming[0] || null)
      })
      .catch(() => {
        if (active) setVisit(null)
      })
    return () => {
      active = false
    }
  }, [])

  if (visit === undefined) return null

  return (
    <section className="cp-home-hero">
      <div className="cp-home-hero-copy">
        <p className="cp-home-hero-kicker">{visit ? 'Your next visit' : 'No upcoming visits'}</p>
        <h2>{visit ? whenOf(visit.scheduled_at) : 'Book a visit when you need care'}</h2>
        <p>
          {visit
            ? [doctorLabel(visit.doctor_name), visit.department, visit.appointment_number].filter(Boolean).join(' · ')
            : 'Choose a doctor and a time that suits you.'}
        </p>
      </div>
      <Link to={visit ? '/app/appointments' : '/app/appointments/book'} className="cp-home-hero-btn">
        {visit ? 'View visits' : 'Book a visit'}
        <Icon name="arrowRight" size={16} />
      </Link>
    </section>
  )
}

function PatientReminders() {
  const [items, setItems] = useState([])
  const [busyId, setBusyId] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetchFollowUps({ page: 1, perPage: 5, status: 'scheduled' })
      .then((res) => {
        if (active) setItems(res?.data?.items || [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  async function complete(id) {
    setBusyId(id)
    setError('')
    try {
      await completeFollowUp(id)
      setItems((prev) => prev.filter((r) => r.id !== id))
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Complete failed')
    } finally {
      setBusyId(null)
    }
  }

  if (!items.length) return null

  return (
    <section className="cp-home-card">
      <PanelHead title="Reminders" to="/app/follow-ups" linkLabel="View all →" />
      {error ? <p className="cp-alert cp-alert-error mb-3">{error}</p> : null}
      <ul className="cp-row-list">
        {items.map((r) => (
          <li key={r.id} className="cp-row">
            <span className={`cp-icon-tile is-${r.type === 'medicine' ? 'ok' : 'info'}`}>
              <Icon name={r.type === 'medicine' ? 'pill' : 'alarm'} />
            </span>
            <div className="cp-row-main">
              <p className="cp-row-title">{r.title}</p>
              <p className="cp-row-sub">{whenOf(r.due_at)}</p>
            </div>
            <button type="button" className="cp-btn cp-btn-sm" disabled={busyId === r.id} onClick={() => complete(r.id)}>
              Complete
            </button>
          </li>
        ))}
      </ul>
    </section>
  )
}

const CARD_TONES = ['accent', 'info', 'ok', 'warn']

export default function SimpleHomePage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const cards = homeCardsForRole(user?.role)
  const isAdmin = user?.role === 'admin' || user?.role === 'navigator'
  const isStaffBoard = user?.role === 'doctor' || user?.role === 'medical'
  const isPatient = user?.role === 'patient'
  const greeting =
    user?.role === 'patient'
      ? 'What would you like to do?'
      : user?.role === 'doctor'
        ? 'Quick actions'
        : user?.role === 'medical'
          ? 'Pharmacy shortcuts'
          : 'Operations dashboard'

  return (
    <AppPageShell
      title={`${t('hello')}${user?.full_name ? `, ${user.full_name.split(' ')[0]}` : ''}`}
      subtitle={`${user?.role} · ${greeting}`}
      breadcrumbs={[
        { label: 'ERP', to: '/app/home' },
        { label: isAdmin ? 'Today board' : 'Home' },
      ]}
      actions={<RunDemoButton />}
    >
      {isPatient && <PatientNextVisit />}
      {isPatient && <CareProgressBar />}

      {isAdmin && <AdminTodayBoard />}
      {isStaffBoard && <StaffTodayBoard />}

      <section className="cp-home-modules">
        <h2 className="cp-erp-panel-title">Quick modules</h2>
        <div className="cp-erp-module-grid">
          {cards.map((card, i) => (
            <Link
              key={card.to}
              to={card.to}
              className={`cp-erp-module-card${card.primary ? ' is-primary' : ''}`}
            >
              <span className={`cp-erp-module-icon cp-icon-tile is-${CARD_TONES[i % CARD_TONES.length]}`} aria-hidden="true">
                <Icon name={iconForRoute(card.to)} size={20} />
              </span>
              <div className="min-w-0">
                <p className="font-semibold">{card.title}</p>
                <p className="cp-erp-module-hint">{card.hint}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {isPatient && <PatientReminders />}

      <p className="text-center text-xs" style={{ color: 'var(--cp-faint)' }}>
        This is guidance only - not a medical diagnosis. Please consult a licensed doctor.
      </p>
      <p className="mt-2 text-center text-xs" style={{ color: 'var(--cp-faint)' }}>
        {DEVELOPER_CREDIT}
      </p>
    </AppPageShell>
  )
}

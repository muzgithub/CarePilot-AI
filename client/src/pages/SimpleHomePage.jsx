import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppPageShell, { ErpKpiCard } from '../components/AppPageShell'
import { RunDemoButton } from '../components/DemoTourOverlay'
import CareProgressBar from '../components/CareProgressBar'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'
import { fetchAdminTodayBoard, fetchNextStep } from '../api/client'
import { formatINR } from '../lib/currency'
import { homeCardsForRole } from '../utils/roleHome'
import { DEVELOPER_CREDIT } from '../lib/credits'

const STAT_ICONS = {
  pendingFees: '💳',
  lowStock: '📦',
  unread: '🔔',
  todayVisits: '📅',
  readyToGive: '💊',
  contact: '✉️',
  guest: '📝',
}

function AdminTodayBoard() {
  const { t } = useLanguage()
  const [board, setBoard] = useState(null)
  const [nextTo, setNextTo] = useState(null)
  const [error, setError] = useState('')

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
    return () => {
      active = false
    }
  }, [])

  if (error) return <p className="mb-6 text-sm text-red-400">{error}</p>
  if (!board) return <p className="mb-6 text-sm" style={{ color: 'var(--cp-muted)' }}>Loading today board...</p>

  const c = board.cards || {}

  const stats = [
    {
      label: t('pendingFees'),
      value: `${c.pending_fees || 0}`,
      hint: formatINR(c.pending_fee_amount || 0, { decimals: 0 }),
      to: '/app/payments',
      icon: STAT_ICONS.pendingFees,
    },
    { label: t('lowStock'), value: String(c.low_stock_count || 0), to: '/app/pharmacy', icon: STAT_ICONS.lowStock },
    { label: t('unread'), value: String(c.unread_messages || 0), to: '/app/notifications', icon: STAT_ICONS.unread },
    { label: 'Today visits', value: String(c.today_visits || 0), to: '/app/appointments', icon: STAT_ICONS.todayVisits },
    { label: 'Ready to Give', value: String(c.ready_to_give || 0), to: '/app/pharmacy', icon: STAT_ICONS.readyToGive },
    {
      label: 'Contact enquiries',
      value: String(c.new_contact_enquiries || 0),
      to: '/app/contact-enquiries',
      icon: STAT_ICONS.contact,
    },
    {
      label: 'Guest bookings',
      value: String(c.new_guest_bookings || 0),
      to: '/app/guest-bookings',
      icon: STAT_ICONS.guest,
    },
  ]

  return (
    <section className="cp-erp-panel space-y-4">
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

      {(board.waiting_queue || []).length > 0 && (
        <div className="cp-erp-data-panel">
          <p className="cp-erp-panel-title">{t('waitingQueue')}</p>
          <ul className="space-y-2 text-sm">
            {board.waiting_queue.map((q) => (
              <li key={q.id} className="flex flex-wrap justify-between gap-2" style={{ color: 'var(--cp-muted)' }}>
                <span>
                  {q.appointment_number} · {q.patient_name}
                </span>
                <span>
                  {q.doctor_name} · {new Date(q.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </li>
            ))}
          </ul>
          <Link to="/app/appointments" className="mt-3 inline-block text-sm text-[var(--cp-accent)] hover:underline">
            Open visits calendar →
          </Link>
        </div>
      )}

      {(board.low_stock || []).length > 0 && (
        <div className="cp-erp-data-panel">
          <p className="cp-erp-panel-title">{t('lowStock')}</p>
          <ul className="space-y-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
            {board.low_stock.map((m) => (
              <li key={m.id}>
                {m.name} {m.strength || ''} - {m.stock_qty} (reorder {m.reorder_level})
              </li>
            ))}
          </ul>
        </div>
      )}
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
  if (!board) return <p className="mb-6 text-sm" style={{ color: 'var(--cp-muted)' }}>Loading today board…</p>

  const c = board.cards || {}
  const isMedical = board.role === 'medical'

  const stats = isMedical
    ? [
        { label: t('pendingFees'), value: String(c.pending_fees || 0), hint: formatINR(c.pending_fee_amount || 0, { decimals: 0 }), to: '/app/payments', icon: '💳' },
        { label: 'Ready to give', value: String(c.ready_to_give || 0), to: '/app/pharmacy', icon: '💊' },
        { label: t('lowStock'), value: String(c.low_stock_count || 0), to: '/app/pharmacy', icon: '📦' },
        { label: 'Today visits', value: String(c.today_visits || 0), to: '/app/appointments', icon: '📅' },
      ]
    : [
        { label: 'Today visits', value: String(c.today_visits || 0), to: '/app/appointments', icon: '📅' },
        { label: t('pendingFees'), value: String(c.pending_fees || 0), hint: formatINR(c.pending_fee_amount || 0, { decimals: 0 }), to: '/app/payments', icon: '💳' },
        { label: 'Issued Rx', value: String(c.ready_to_give || 0), to: '/app/prescriptions?status=issued', icon: '💊' },
        { label: t('unread'), value: String(c.unread_messages || 0), to: '/app/notifications', icon: '🔔' },
      ]

  return (
    <section className="cp-erp-panel space-y-4 mb-6">
      <h2 className="cp-erp-panel-title">{t('todayBoard')}</h2>
      <div className="cp-erp-kpi-grid">
        {stats.map((item) => (
          <ErpKpiCard key={item.label} {...item} />
        ))}
      </div>
      {(board.waiting_queue || []).length > 0 && (
        <div className="cp-erp-data-panel">
          <p className="cp-erp-panel-title">{t('waitingQueue')}</p>
          <ul className="space-y-2 text-sm">
            {board.waiting_queue.map((q) => (
              <li key={q.id} className="flex flex-wrap justify-between gap-2" style={{ color: 'var(--cp-muted)' }}>
                <span>{q.appointment_number} · {q.patient_name}</span>
                <span>{new Date(q.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(board.pharmacy_queue || []).length > 0 && (
        <div className="cp-erp-data-panel">
          <p className="cp-erp-panel-title">Pharmacy queue</p>
          <ul className="space-y-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
            {board.pharmacy_queue.map((o) => (
              <li key={o.id}>{o.order_number} · {o.patient_name} · {formatINR(o.total_amount || 0)}</li>
            ))}
          </ul>
        </div>
      )}
    </section>
  )
}

const CARD_ICONS = ['🏠', '📋', '💊', '📅', '🧭', '💬', '📊', '🔔']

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
      {isPatient && <CareProgressBar className="mb-6" />}

      {isAdmin && <AdminTodayBoard />}
      {isStaffBoard && <StaffTodayBoard />}

      <section className="cp-erp-panel">
        <h2 className="cp-erp-panel-title">Quick modules</h2>
        <div className="cp-erp-module-grid">
          {cards.map((card, i) => (
            <Link
              key={card.to}
              to={card.to}
              className={`cp-erp-module-card${card.primary ? ' is-primary' : ''}`}
            >
              <span className="cp-erp-module-icon" aria-hidden="true">
                {CARD_ICONS[i % CARD_ICONS.length]}
              </span>
              <div>
                <p className="font-semibold">{card.title}</p>
                <p className="mt-1 text-sm opacity-90">{card.hint}</p>
              </div>
            </Link>
          ))}
        </div>
      </section>

      <p className="text-center text-xs" style={{ color: 'var(--cp-faint)' }}>
        This is guidance only - not a medical diagnosis. Please consult a licensed doctor.
      </p>
      <p className="mt-2 text-center text-xs" style={{ color: 'var(--cp-faint)' }}>
        {DEVELOPER_CREDIT}
      </p>
    </AppPageShell>
  )
}

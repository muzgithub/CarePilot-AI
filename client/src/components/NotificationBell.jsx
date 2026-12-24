import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchNotificationUnreadCount, markAllNotificationsRead } from '../api/client'
import GlassLoader from './GlassLoader'
import { useToast } from '../context/ToastContext'

export default function NotificationBell() {
  const { pushToast } = useToast()
  const [count, setCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(false)
  const prevCount = useRef(0)
  const ref = useRef(null)

  const refresh = useCallback(async () => {
    try {
      const res = await fetchNotificationUnreadCount()
      const next = Number(res?.data?.unread_count || 0)
      if (next > prevCount.current && prevCount.current > 0) {
        pushToast({
          title: 'New message',
          body: 'You have a new CarePilot notification.',
          channel: 'toast',
          variant: 'info',
        })
      }
      prevCount.current = next
      setCount(next)
    } catch {
      // ignore poll errors
    }
  }, [pushToast])

  useEffect(() => {
    refresh()
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') refresh()
    }, 60000)
    return () => window.clearInterval(id)
  }, [refresh])

  useEffect(() => {
    function onDoc(e) {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false)
    }
    function onKey(e) {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('click', onDoc)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('click', onDoc)
      document.removeEventListener('keydown', onKey)
    }
  }, [])

  async function openPanel() {
    setOpen((v) => !v)
    if (!open) {
      setLoading(true)
      try {
        const { fetchNotifications } = await import('../api/client')
        const res = await fetchNotifications({ page: 1, perPage: 6, unread: true })
        setItems(res?.data?.items || [])
        setCount(res?.data?.unread_count ?? count)
      } catch {
        setItems([])
      } finally {
        setLoading(false)
      }
    }
  }

  async function markAll() {
    try {
      await markAllNotificationsRead()
      setItems([])
      setCount(0)
      prevCount.current = 0
    } catch {
      // ignore
    }
  }

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        className="cp-btn relative"
        aria-label={count ? `${count} unread notifications` : 'Notifications'}
        aria-expanded={open}
        aria-haspopup="menu"
        title="Notifications"
        onClick={openPanel}
      >
        <span aria-hidden="true" style={{ fontSize: '1.05rem' }}>
          🔔
        </span>
        {count > 0 && (
          <span
            className="absolute -right-1 -top-1 min-w-[1.15rem] rounded-full px-1 text-center text-[10px] font-bold leading-5"
            style={{ background: 'var(--cp-danger)', color: '#fff' }}
          >
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>

      {open && (
        <div
          className="cp-menu"
          role="menu"
          style={{
            right: 0,
            left: 'auto',
            width: 'min(22rem, 90vw)',
            maxHeight: '24rem',
            overflow: 'auto',
            padding: '0.5rem',
          }}
        >
          <div className="mb-2 flex items-center justify-between gap-2 px-2 pt-1">
            <p className="text-sm font-semibold">Notifications</p>
            <div className="flex gap-2 text-xs">
              {count > 0 && (
                <button type="button" className="cp-btn" style={{ padding: '0.25rem 0.5rem' }} onClick={markAll}>
                  Mark all read
                </button>
              )}
              <Link to="/app/notifications" className="cp-btn" style={{ padding: '0.25rem 0.5rem' }} onClick={() => setOpen(false)}>
                Open inbox
              </Link>
            </div>
          </div>
          {loading && <GlassLoader variant="inline" label="Loading notifications…" />}
          {!loading && items.length === 0 && (
            <p className="px-2 py-3 text-sm" style={{ color: 'var(--cp-muted)' }}>
              You are all caught up.
            </p>
          )}
          {!loading &&
            items.map((n) => (
              <Link
                key={n.id}
                to="/app/notifications"
                role="menuitem"
                onClick={() => setOpen(false)}
                className="block rounded-lg px-2 py-2 text-left"
                style={{ borderBottom: '1px solid var(--cp-border)' }}
              >
                <p className="text-sm font-medium">{n.title}</p>
                <p className="mt-0.5 line-clamp-2 text-xs" style={{ color: 'var(--cp-muted)' }}>
                  {n.body}
                </p>
                <p className="mt-1 text-[10px] uppercase" style={{ color: 'var(--cp-faint)' }}>
                  {n.channel} · {n.priority}
                </p>
              </Link>
            ))}
        </div>
      )}
    </div>
  )
}

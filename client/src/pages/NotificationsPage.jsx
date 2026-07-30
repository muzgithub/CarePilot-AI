import { useEffect, useState } from 'react'
import {
  fetchNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  sendNotification,
} from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'

const CHANNELS = [
  { id: 'toast', label: 'Toast', hint: 'In-browser toast popup' },
  { id: 'email', label: 'Mock Email', hint: 'Stored mock email preview' },
  { id: 'sms', label: 'Mock SMS', hint: 'Stored mock SMS preview' },
]

export default function NotificationsPage() {
  const { user } = useAuth()
  const { pushToast } = useToast()
  const [items, setItems] = useState([])
  const [unread, setUnread] = useState(0)
  const [page, setPage] = useState(1)
  const [pagination, setPagination] = useState(null)
  const [channelFilter, setChannelFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({
    channel: 'toast',
    title: '',
    body: '',
    recipient: '',
  })
  const [lastMock, setLastMock] = useState(null)

  async function load(nextPage = page, nextChannel = channelFilter) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchNotifications({
        page: nextPage,
        perPage: 8,
        channel: nextChannel || undefined,
      })
      setItems(res?.data?.items || [])
      setPagination(res?.data?.pagination || null)
      setUnread(res?.data?.unread_count ?? 0)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load notifications')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(page, channelFilter)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, channelFilter])

  async function handleSend(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const payload = {
        channel: form.channel,
        title: form.title,
        body: form.body,
        user_id: user?.id,
        show_toast: true,
      }
      if (form.recipient) payload.recipient = form.recipient

      const res = await sendNotification(payload)
      const toast = res?.data?.toast
      if (toast) {
        pushToast(toast)
      }
      setLastMock(res?.data?.mock ?? null)
      setMessage(`Sent via ${form.channel} (${res?.data?.notification?.delivery_status || 'sent'})`)
      setForm((f) => ({ ...f, title: '', body: '', recipient: '' }))
      await load(1, channelFilter)
      setPage(1)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Send failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleRead(id) {
    setBusy(true)
    try {
      await markNotificationRead(id)
      await load(page, channelFilter)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Mark read failed')
    } finally {
      setBusy(false)
    }
  }

  async function handleReadAll() {
    setBusy(true)
    try {
      await markAllNotificationsRead()
      setMessage('All notifications marked as read')
      await load(page, channelFilter)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Mark all failed')
    } finally {
      setBusy(false)
    }
  }

  return (
    <main className="mx-auto max-w-4xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">Messages</h1>
          <p className="mt-2 text-slate-400">
            Toast popups, mock email, and mock SMS — nothing is delivered externally.
          </p>
        </div>
        <p className="text-sm text-amber-200">Unread: {unread}</p>
      </div>

      {message && <p className="text-sm text-teal-300">{message}</p>}
      {error && <p className="text-sm text-red-400">{error}</p>}

      <form
        onSubmit={handleSend}
        className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
      >
        <h2 className="text-sm font-medium text-slate-300">Send notification</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {CHANNELS.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setForm((f) => ({ ...f, channel: c.id }))}
              className={`rounded-xl border px-3 py-3 text-left ${
                form.channel === c.id
                  ? 'border-teal-500/50 bg-teal-500/10'
                  : 'border-slate-800 hover:border-slate-600'
              }`}
            >
              <p className="font-medium text-slate-100">{c.label}</p>
              <p className="mt-1 text-xs text-slate-500">{c.hint}</p>
            </button>
          ))}
        </div>
        <input
          required
          value={form.title}
          onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
          placeholder="Title"
          className="field w-full"
        />
        <textarea
          required
          rows={3}
          value={form.body}
          onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
          placeholder="Message body"
          className="field w-full"
        />
        {(form.channel === 'email' || form.channel === 'sms') && (
          <input
            value={form.recipient}
            onChange={(e) => setForm((f) => ({ ...f, recipient: e.target.value }))}
            placeholder={form.channel === 'email' ? 'Email (optional — defaults to your login)' : 'Phone (optional)'}
            className="field w-full"
          />
        )}
        <button
          type="submit"
          disabled={busy}
          className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
        >
          {busy ? 'Sending…' : `Send ${form.channel}`}
        </button>
      </form>

      {lastMock && (
        <section className="rounded-2xl border border-slate-800 bg-slate-950/60 p-4">
          <h2 className="text-sm font-medium text-slate-300">Last mock delivery</h2>
          <p className="mt-1 text-xs text-slate-500">
            {lastMock.channel} → {lastMock.recipient} · {lastMock.delivery_status}
          </p>
          <pre className="mt-3 whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-900/80 p-3 text-xs text-slate-300">
            {lastMock.preview}
          </pre>
        </section>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-sm font-medium text-slate-300">Inbox</h2>
          <div className="flex flex-wrap gap-2">
            <select
              value={channelFilter}
              onChange={(e) => {
                setPage(1)
                setChannelFilter(e.target.value)
              }}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="">All channels</option>
              <option value="toast">toast</option>
              <option value="email">email</option>
              <option value="sms">sms</option>
              <option value="in_app">in_app</option>
            </select>
            <button
              type="button"
              disabled={busy || unread === 0}
              onClick={handleReadAll}
              className="rounded-lg border border-slate-600 px-3 py-2 text-sm text-slate-300 disabled:opacity-40"
            >
              Mark all read
            </button>
          </div>
        </div>

        {loading ? (
          <p className="text-slate-400">Loading...</p>
        ) : (
          <div className="space-y-2">
            {items.map((n) => (
              <article
                key={n.id}
                className={`rounded-2xl border px-4 py-3 ${
                  n.priority === 'urgent'
                    ? 'border-rose-600/70 bg-rose-950/40'
                    : n.is_read
                      ? 'border-slate-800 bg-slate-900/40'
                      : 'border-teal-500/30 bg-teal-500/5'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    {n.priority === 'urgent' && (
                      <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-rose-400">
                        Urgent alert
                      </p>
                    )}
                    <p className="font-medium text-slate-100">{n.title}</p>
                    <p className="mt-1 text-sm text-slate-400">{n.body}</p>
                    <p className="mt-1 text-xs text-slate-500">
                      {n.channel} · {n.delivery_status}
                      {n.priority === 'urgent' ? ' · urgent' : ''}
                      {n.recipient ? ` · ${n.recipient}` : ''} · {n.created_at}
                    </p>
                    {n.mock_preview && (
                      <details className="mt-2">
                        <summary className="cursor-pointer text-xs text-teal-400">
                          Mock preview
                        </summary>
                        <pre className="mt-2 whitespace-pre-wrap text-xs text-slate-400">
                          {n.mock_preview}
                        </pre>
                      </details>
                    )}
                  </div>
                  {!n.is_read && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => handleRead(n.id)}
                      className="rounded-lg border border-slate-600 px-3 py-1.5 text-xs text-slate-300"
                    >
                      Mark read
                    </button>
                  )}
                </div>
              </article>
            ))}
            {items.length === 0 && <p className="text-slate-500">No notifications yet.</p>}
          </div>
        )}

        {pagination && (
          <div className="flex items-center gap-3 text-sm text-slate-400">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded border border-slate-700 px-2 py-1 disabled:opacity-40"
            >
              Prev
            </button>
            <span>
              Page {pagination.page} / {pagination.total_pages}
            </span>
            <button
              type="button"
              disabled={page >= pagination.total_pages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded border border-slate-700 px-2 py-1 disabled:opacity-40"
            >
              Next
            </button>
          </div>
        )}
      </section>

      <style>{`
        .field {
          border-radius: 0.5rem;
          border: 1px solid rgb(51 65 85);
          background: rgb(2 6 23);
          padding: 0.5rem 0.75rem;
          font-size: 0.875rem;
          outline: none;
        }
        .field:focus { border-color: rgb(20 184 166); }
      `}</style>
    </main>
  )
}

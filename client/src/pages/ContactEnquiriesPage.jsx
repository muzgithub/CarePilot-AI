import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppPageShell from '../components/AppPageShell'
import ResponsiveDataTable from '../components/ResponsiveDataTable'
import { fetchContactEnquiries, updateContactEnquiry } from '../api/client'

export default function ContactEnquiriesPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  async function load(nextStatus = status) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchContactEnquiries({ status: nextStatus || undefined })
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load enquiries')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(status)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status])

  async function markStatus(id, nextStatus) {
    setBusyId(id)
    try {
      await updateContactEnquiry(id, { status: nextStatus })
      await load(status)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  const items = data?.items || []

  return (
    <AppPageShell
      title="Contact enquiries"
      subtitle="Messages from the public hospital website contact form"
      actions={
        <Link to="/app/home" className="cp-btn">
          ← Home
        </Link>
      }
    >
      <div className="cp-app-toolbar">
        <select className="field field-input max-w-xs" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          <option value="new">New</option>
          <option value="read">Read</option>
          <option value="closed">Closed</option>
        </select>
        {data?.new_count != null ? (
          <span className="cp-badge cp-badge-accent">{data.new_count} new</span>
        ) : null}
        <Link to="/app/guest-bookings" className="cp-btn text-sm">
          Guest bookings
        </Link>
      </div>

      {error ? <p className="cp-alert cp-alert-error">{error}</p> : null}

      <ResponsiveDataTable
        loading={loading}
        emptyMessage="No contact enquiries yet"
        getRowKey={(row) => row.id}
        mobileTitle={(row) => row.full_name}
        columns={[
          { key: 'name', label: 'Name', render: (r) => r.full_name },
          { key: 'phone', label: 'Phone', render: (r) => r.phone },
          { key: 'email', label: 'Email', render: (r) => r.email || '-' },
          {
            key: 'message',
            label: 'Message',
            render: (r) => <span className="line-clamp-2 max-w-xs">{r.message}</span>,
          },
          {
            key: 'status',
            label: 'Status',
            render: (r) => <span className="cp-badge">{r.status}</span>,
          },
          {
            key: 'date',
            label: 'Received',
            render: (r) => new Date(r.created_at).toLocaleString(),
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-2">
                {r.status === 'new' && (
                  <button type="button" className="cp-btn text-xs" disabled={busyId === r.id} onClick={() => markStatus(r.id, 'read')}>
                    Mark read
                  </button>
                )}
                {r.status !== 'closed' && (
                  <button type="button" className="cp-btn text-xs" disabled={busyId === r.id} onClick={() => markStatus(r.id, 'closed')}>
                    Close
                  </button>
                )}
              </div>
            ),
          },
        ]}
        rows={items}
      />
    </AppPageShell>
  )
}

import Icon from '../components/Icon'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppPageShell from '../components/AppPageShell'
import PageNextStep from '../components/PageNextStep'
import ResponsiveDataTable from '../components/ResponsiveDataTable'
import { fetchGuestBookings, updateGuestBooking } from '../api/client'

export default function GuestBookingsPage() {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState(null)

  async function load(nextStatus = status) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchGuestBookings({ status: nextStatus || undefined })
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load guest bookings')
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
      await updateGuestBooking(id, { status: nextStatus })
      await load(status)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  const items = data?.items || []
  const newBookings = items.filter((r) => r.status === 'new')

  return (
    <AppPageShell
      title="Guest bookings"
      subtitle="Appointment requests from the public Book a visit form"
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
          <option value="contacted">Contacted</option>
          <option value="booked">Booked</option>
          <option value="closed">Closed</option>
        </select>
        <Link to="/app/contact-enquiries" className="cp-btn text-sm">
          Contact enquiries
        </Link>
      </div>

      {error ? <p className="cp-alert cp-alert-error">{error}</p> : null}

      <PageNextStep showSecondary={false} />

      {newBookings.length > 0 && (
        <section className="cp-page-next-step">
          <div className="cp-page-next-step-inner">
            <div>
              <p className="cp-next-step-kicker"><Icon name="spark" size={12} /> AI-guided · Guest intake</p>
              <p className="cp-next-step-title">
                {newBookings.length} new booking{newBookings.length > 1 ? 's' : ''} to confirm
              </p>
              <p className="cp-next-step-hint">
                Match department &quot;{newBookings[0].department}&quot; to a doctor, then mark contacted →
                booked. Ask the assistant: &quot;Match guest department to available doctors&quot;.
              </p>
            </div>
            <Link to="/app/appointments/book" className="cp-btn cp-btn-primary text-sm">
              Open booking →
            </Link>
          </div>
        </section>
      )}

      <ResponsiveDataTable
        loading={loading}
        emptyMessage="No guest booking requests yet"
        getRowKey={(row) => row.id}
        mobileTitle={(row) => row.full_name}
        columns={[
          { key: 'name', label: 'Name', render: (r) => r.full_name },
          { key: 'phone', label: 'Phone', render: (r) => r.phone },
          { key: 'email', label: 'Email', render: (r) => r.email || '-' },
          { key: 'dept', label: 'Department', render: (r) => r.department },
          { key: 'date', label: 'Preferred', render: (r) => r.preferred_date || '-' },
          {
            key: 'message',
            label: 'Notes',
            render: (r) => <span className="line-clamp-2 max-w-xs">{r.message || '-'}</span>,
          },
          {
            key: 'status',
            label: 'Status',
            render: (r) => <span className="cp-badge">{r.status}</span>,
          },
          {
            key: 'received',
            label: 'Received',
            render: (r) => new Date(r.created_at).toLocaleString(),
          },
          {
            key: 'actions',
            label: 'Actions',
            render: (r) => (
              <div className="flex flex-wrap gap-2">
                {r.status === 'new' && (
                  <button
                    type="button"
                    className="cp-btn text-xs"
                    disabled={busyId === r.id}
                    onClick={() => markStatus(r.id, 'contacted')}
                  >
                    Contacted
                  </button>
                )}
                {r.status === 'contacted' && (
                  <button
                    type="button"
                    className="cp-btn text-xs"
                    disabled={busyId === r.id}
                    onClick={() => markStatus(r.id, 'booked')}
                  >
                    Booked
                  </button>
                )}
                {r.status !== 'closed' && (
                  <button
                    type="button"
                    className="cp-btn text-xs"
                    disabled={busyId === r.id}
                    onClick={() => markStatus(r.id, 'closed')}
                  >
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

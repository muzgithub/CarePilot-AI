import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import AppPageShell from '../components/AppPageShell'
import ResponsiveDataTable from '../components/ResponsiveDataTable'
import { cancelPrescription, fetchPrescriptions, issuePrescription } from '../api/client'
import { useAuth } from '../context/AuthContext'

const CAN_WRITE = ['admin', 'navigator', 'doctor']

export default function PrescriptionsPage() {
  const { user } = useAuth()
  const canWrite = CAN_WRITE.includes(user?.role)
  const isPatient = user?.role === 'patient'
  const [data, setData] = useState(null)
  const [page, setPage] = useState(1)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState(null)

  async function load(nextPage = page, nextStatus = status) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchPrescriptions({
        page: nextPage,
        perPage: 8,
        status: nextStatus || undefined,
      })
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load prescriptions')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    load(page, status)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, status])

  async function handleIssue(id) {
    setBusyId(id)
    try {
      await issuePrescription(id)
      await load(page, status)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Issue failed')
    } finally {
      setBusyId(null)
    }
  }

  async function handleCancel(id, number) {
    if (!window.confirm(`Cancel prescription ${number}?`)) return
    setBusyId(id)
    try {
      await cancelPrescription(id)
      await load(page, status)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Cancel failed')
    } finally {
      setBusyId(null)
    }
  }

  const items = data?.items || []
  const pagination = data?.pagination

  return (
    <AppPageShell
      title="Medicines"
      subtitle={isPatient ? 'Your prescriptions - order from here' : 'Write and issue prescriptions'}
      actions={
        canWrite ? (
          <div className="flex flex-wrap gap-2">
            <Link to="/app/reports" className="cp-btn">
              Upload scanned Rx
            </Link>
            <Link to="/app/prescriptions/new" className="cp-btn cp-btn-primary">
              New prescription
            </Link>
          </div>
        ) : null
      }
    >
      <div className="cp-alert" style={{ borderColor: 'var(--cp-warn-border)', background: 'var(--cp-warn-bg)', color: 'var(--cp-warn-text)' }}>
        {data?.disclaimer ||
          'This recommendation is not a medical diagnosis. Please consult a licensed healthcare professional.'}
      </div>

      <select
        value={status}
        onChange={(e) => {
          setPage(1)
          setStatus(e.target.value)
        }}
        className="field field-input max-w-xs"
      >
        <option value="">All statuses</option>
        <option value="draft">Draft</option>
        <option value="issued">Issued</option>
        <option value="cancelled">Cancelled</option>
      </select>

      {error && <p className="cp-alert cp-alert-error">{error}</p>}
      {loading ? <p style={{ color: 'var(--cp-muted)' }}>Loading...</p> : null}

      <ResponsiveDataTable
        emptyMessage="No prescriptions found."
        getRowKey={(rx) => rx.id}
        mobileTitle={(rx) => rx.prescription_number}
        columns={[
          { key: 'number', label: 'Number', render: (rx) => <span className="font-mono text-xs" style={{ color: 'var(--cp-accent)' }}>{rx.prescription_number}</span> },
          { key: 'patient', label: 'Patient', render: (rx) => (<><p>{rx.patient_name}</p><p className="text-xs" style={{ color: 'var(--cp-faint)' }}>{rx.patient_code}</p></>) },
          { key: 'doctor', label: 'Doctor', render: (rx) => (<><p>{rx.doctor_name}</p><p className="text-xs" style={{ color: 'var(--cp-faint)' }}>{rx.doctor_code}</p></>) },
          { key: 'items', label: 'Items', render: (rx) => rx.item_count },
          { key: 'status', label: 'Status', render: (rx) => <span className="cp-badge">{rx.status}</span> },
          {
            key: 'actions',
            label: 'Actions',
            render: (rx) => (
              <div className="flex flex-wrap gap-2 text-sm">
                <Link to={`/app/prescriptions/${rx.id}`} style={{ color: 'var(--cp-accent)' }}>Open</Link>
                {isPatient && rx.status === 'issued' && (
                  <Link to={`/app/pharmacy?prescription_id=${rx.id}`} style={{ color: 'var(--cp-accent)' }}>Order</Link>
                )}
                {canWrite && rx.status === 'draft' && (
                  <button type="button" disabled={busyId === rx.id} onClick={() => handleIssue(rx.id)} style={{ color: 'var(--cp-accent)' }}>Issue</button>
                )}
                {canWrite && rx.status !== 'cancelled' && (
                  <button type="button" disabled={busyId === rx.id} onClick={() => handleCancel(rx.id, rx.prescription_number)} style={{ color: 'var(--cp-danger)' }}>Cancel</button>
                )}
              </div>
            ),
          },
        ]}
        rows={loading ? [] : items}
      />

      {pagination && (
        <div className="flex flex-wrap items-center justify-between gap-3 text-sm" style={{ color: 'var(--cp-muted)' }}>
          <p>
            Page {pagination.page} of {pagination.total_pages} · {pagination.total} total
          </p>
          <div className="flex gap-2">
            <button type="button" className="cp-btn" disabled={pagination.page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              Previous
            </button>
            <button type="button" className="cp-btn" disabled={pagination.page >= pagination.total_pages} onClick={() => setPage((p) => p + 1)}>
              Next
            </button>
          </div>
        </div>
      )}
    </AppPageShell>
  )
}

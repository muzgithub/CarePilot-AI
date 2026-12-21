import { useLanguage } from '../context/LanguageContext'
import { downloadCareReportPdf } from '../lib/pdfDocs'
import { useEffect, useState } from 'react'
import { fetchCareReport, fetchJourneyTimeline, fetchPatients } from '../api/client'
import AppPageShell from '../components/AppPageShell'
import CareProgressBar from '../components/CareProgressBar'
import { useAuth } from '../context/AuthContext'

const STAGE_ACCENTS = {
  registration: '#64748b',
  symptoms: '#0d9488',
  lifestyle: '#06b6d4',
  navigation: '#0284c7',
  appointment: '#6366f1',
  reports: '#8b5cf6',
  prescription: '#d946ef',
  pharmacy: '#ec4899',
  payment: '#f59e0b',
  follow_up: '#f97316',
  alerts: '#10b981',
}

export default function JourneyTimelinePage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const isPatient = user?.role === 'patient'
  const canReport = ['patient', 'doctor', 'admin', 'navigator'].includes(user?.role)
  const [patients, setPatients] = useState([])
  const [patientId, setPatientId] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reportBusy, setReportBusy] = useState(false)

  useEffect(() => {
    if (isPatient) {
      load()
      return
    }
    fetchPatients({ page: 1, perPage: 50 }).then((res) => {
      const items = res?.data?.items || []
      setPatients(items)
      const pat0001 = items.find((p) => p.patient_code === 'PAT-0001')
      if (pat0001) {
        setPatientId(String(pat0001.id))
      } else if (items[0]) {
        setPatientId(String(items[0].id))
      }
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPatient])

  useEffect(() => {
    if (!isPatient && patientId) {
      load(patientId)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [patientId])

  async function load(nextPatientId = patientId) {
    setLoading(true)
    setError('')
    try {
      const res = await fetchJourneyTimeline(
        isPatient ? undefined : String(nextPatientId),
      )
      setData(res?.data ?? null)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Failed to load journey')
      setData(null)
    } finally {
      setLoading(false)
    }
  }

  async function handleCareReportPdf() {
    setReportBusy(true)
    setError('')
    try {
      const res = await fetchCareReport(isPatient ? undefined : patientId)
      downloadCareReportPdf(res?.data)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Care report failed')
    } finally {
      setReportBusy(false)
    }
  }

  return (
    <AppPageShell
      title={t('myJourney')}
      subtitle="Complete path from symptoms to follow-up — navigation guidance only, not a diagnosis."
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {!isPatient && (
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="field field-input text-sm"
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patient_code} - {p.full_name}
                </option>
              ))}
            </select>
          )}
          {canReport && (
            <button
              type="button"
              disabled={reportBusy || (!isPatient && !patientId)}
              onClick={handleCareReportPdf}
              className="cp-btn cp-btn-primary"
            >
              {reportBusy ? t('loading') : t('downloadCareReport')}
            </button>
          )}
        </div>
      }
    >
      {error && <p className="cp-alert cp-alert-error">{error}</p>}

      {loading && (
        <div className="space-y-4" aria-busy="true" aria-label="Loading journey">
          <div className="cp-card h-28 animate-pulse p-5" style={{ background: 'var(--cp-surface-2)' }} />
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="cp-card h-20 animate-pulse p-4"
              style={{ background: 'var(--cp-surface-2)' }}
            />
          ))}
        </div>
      )}

      {!loading && data && (
        <>
          <CareProgressBar patientId={isPatient ? undefined : patientId} />

          <section className="cp-card cp-erp-form-card p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div>
                <p className="font-mono text-xs font-semibold" style={{ color: 'var(--cp-accent)' }}>
                  {data.patient?.patient_code}
                </p>
                <h2 className="mt-1 text-xl font-bold" style={{ color: 'var(--cp-text)' }}>
                  {data.patient?.full_name}
                </h2>
              </div>
              <span className="cp-badge">{data.event_count} timeline events</span>
            </div>
            <div className="mt-4 flex flex-wrap gap-2">
              {(data.stages || []).map((s) => (
                <span
                  key={s.key}
                  className="rounded-full border px-3 py-1 text-xs font-medium"
                  style={
                    s.reached
                      ? {
                          borderColor: 'var(--cp-accent)',
                          color: 'var(--cp-accent)',
                          background: 'color-mix(in srgb, var(--cp-accent) 10%, transparent)',
                        }
                      : {
                          borderColor: 'var(--cp-border)',
                          color: 'var(--cp-faint)',
                        }
                  }
                >
                  {s.label}
                  {s.count > 0 ? ` (${s.count})` : ''}
                </span>
              ))}
            </div>
          </section>

          <section className="relative space-y-0 pl-2">
            <div
              className="absolute bottom-2 left-[1.15rem] top-2 w-0.5"
              style={{ background: 'var(--cp-border)' }}
            />
            {(data.events || []).map((ev) => {
              const dotColor = STAGE_ACCENTS[ev.stage] || '#64748b'
              return (
                <article key={ev.id} className="relative flex gap-4 pb-5">
                  <div
                    className="relative z-10 mt-2 h-4 w-4 shrink-0 rounded-full border-2"
                    style={{
                      borderColor: dotColor,
                      background: 'var(--cp-bg-elevated)',
                    }}
                  />
                  <div className="cp-card min-w-0 flex-1 px-4 py-3.5">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <p className="font-semibold" style={{ color: 'var(--cp-text)' }}>
                        {ev.title}
                      </p>
                      <p className="font-mono text-xs" style={{ color: 'var(--cp-faint)' }}>
                        {ev.occurred_at}
                      </p>
                    </div>
                    <p className="mt-1 text-sm" style={{ color: 'var(--cp-muted)' }}>
                      {ev.summary}
                    </p>
                    <p
                      className="mt-2 inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wide"
                      style={{ color: dotColor }}
                    >
                      <span>{ev.stage}</span>
                      <span style={{ color: 'var(--cp-faint)' }}>· {ev.type}</span>
                      {ev.entity_id ? (
                        <span style={{ color: 'var(--cp-faint)' }}>· #{ev.entity_id}</span>
                      ) : null}
                    </p>
                  </div>
                </article>
              )
            })}
            {(data.events || []).length === 0 && (
              <div className="cp-card ml-8 p-6 text-center text-sm" style={{ color: 'var(--cp-muted)' }}>
                No journey events yet for this patient.
              </div>
            )}
          </section>

          <p
            className="cp-alert text-xs"
            style={{
              borderColor: 'var(--cp-warn-border)',
              background: 'var(--cp-warn-bg)',
              color: 'var(--cp-warn-text)',
            }}
          >
            {data.disclaimer}
          </p>
        </>
      )}
    </AppPageShell>
  )
}

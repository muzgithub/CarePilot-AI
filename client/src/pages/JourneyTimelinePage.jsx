import { useLanguage } from '../context/LanguageContext'
import { downloadCareReportPdf } from '../lib/pdfDocs'
import { useEffect, useState } from 'react'
import { fetchCareReport, fetchJourneyTimeline, fetchPatients } from '../api/client'
import CareProgressBar from '../components/CareProgressBar'
import { useAuth } from '../context/AuthContext'

const STAGE_COLORS = {
  registration: 'border-slate-500',
  symptoms: 'border-teal-500',
  lifestyle: 'border-cyan-500',
  navigation: 'border-sky-500',
  appointment: 'border-indigo-400',
  reports: 'border-violet-400',
  prescription: 'border-fuchsia-400',
  pharmacy: 'border-pink-400',
  payment: 'border-amber-400',
  follow_up: 'border-orange-400',
  alerts: 'border-emerald-400',
}

export default function JourneyTimelinePage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const isPatient = user?.role === 'patient'
  const canReport = ['patient', 'doctor', 'admin', 'navigator'].includes(user?.role)
  const [patients, setPatients] = useState([])
  const [patientId, setPatientId] = useState('')
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(false)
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
    <main className="mx-auto max-w-4xl px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t('myJourney')}</h1>
          <p className="mt-2 text-slate-400">
            Complete path from symptoms to follow-up - navigation guidance only, not a diagnosis.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {canReport && (
            <button
              type="button"
              disabled={reportBusy || (!isPatient && !patientId)}
              onClick={handleCareReportPdf}
              className="rounded-xl bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-50"
            >
              {reportBusy ? t('loading') : t('downloadCareReport')}
            </button>
          )}
          {!isPatient && (
            <select
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
              className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-sm"
            >
              <option value="">Select patient...</option>
              {patients.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.patient_code} - {p.full_name}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {error && <p className="text-sm text-red-400">{error}</p>}
      {loading && <p className="text-slate-400">Loading journey...</p>}

      {!loading && data && (
        <>
          <CareProgressBar patientId={isPatient ? undefined : patientId} />

          <section className="rounded-2xl border border-slate-800 bg-slate-900/70 p-5">
            <p className="font-mono text-sm text-teal-300">{data.patient?.patient_code}</p>
            <h2 className="mt-1 text-xl font-semibold">{data.patient?.full_name}</h2>
            <p className="mt-1 text-sm text-slate-400">{data.event_count} timeline events</p>
            <div className="mt-4 flex flex-wrap gap-2">
              {(data.stages || []).map((s) => (
                <span
                  key={s.key}
                  className={`rounded-full border px-3 py-1 text-xs ${
                    s.reached
                      ? 'border-teal-500/40 text-teal-200'
                      : 'border-slate-700 text-slate-500'
                  }`}
                >
                  {s.label}
                  {s.count > 0 ? ` (${s.count})` : ''}
                </span>
              ))}
            </div>
          </section>

          <section className="relative space-y-0 pl-2">
            <div className="absolute bottom-2 left-[1.15rem] top-2 w-px bg-slate-800" />
            {(data.events || []).map((ev) => (
              <article key={ev.id} className="relative flex gap-4 pb-6">
                <div
                  className={`relative z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-2 bg-slate-950 ${
                    STAGE_COLORS[ev.stage] || 'border-slate-500'
                  }`}
                />
                <div className="min-w-0 flex-1 rounded-2xl border border-slate-800 bg-slate-900/60 px-4 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="font-medium text-slate-100">{ev.title}</p>
                    <p className="font-mono text-xs text-slate-500">{ev.occurred_at}</p>
                  </div>
                  <p className="mt-1 text-sm text-slate-400">{ev.summary}</p>
                  <p className="mt-2 text-[10px] uppercase tracking-wide text-slate-500">
                    {ev.stage} · {ev.type}
                    {ev.entity_id ? ` · #${ev.entity_id}` : ''}
                  </p>
                </div>
              </article>
            ))}
            {(data.events || []).length === 0 && (
              <p className="pl-10 text-slate-500">No journey events yet for this patient.</p>
            )}
          </section>

          <p className="text-xs text-amber-200/90 border border-amber-500/20 rounded-lg px-3 py-2 bg-amber-500/5">
            {data.disclaimer}
          </p>
        </>
      )}
    </main>
  )
}

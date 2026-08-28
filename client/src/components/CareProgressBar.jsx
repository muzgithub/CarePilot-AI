import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchCareProgress, fetchNextStep } from '../api/client'
import { useLanguage } from '../context/LanguageContext'

const FALLBACK_STEPS = [
  { key: 'booked', label: 'Booked', done: false },
  { key: 'visit', label: 'Visit', done: false },
  { key: 'rx', label: 'Rx', done: false },
  { key: 'paid', label: 'Paid', done: false },
]

export default function CareProgressBar({ patientId, className = '', compact = false, showNextStep = true }) {
  const { t } = useLanguage()
  const [progress, setProgress] = useState(null)
  const [nextStep, setNextStep] = useState(null)

  useEffect(() => {
    let active = true
    Promise.all([fetchCareProgress(patientId), fetchNextStep(patientId)])
      .then(([progressRes, stepRes]) => {
        if (!active) return
        setProgress(progressRes?.data?.care_progress ?? null)
        setNextStep(stepRes?.data?.next_step ?? null)
      })
      .catch(() => {
        if (active) setProgress({ steps: FALLBACK_STEPS, percent: 0 })
      })
    return () => {
      active = false
    }
  }, [patientId])

  const steps = progress?.steps || FALLBACK_STEPS
  const labelMap = {
    booked: t('booked'),
    visit: t('visit'),
    rx: t('rx'),
    paid: t('paid'),
  }

  return (
    <section
      className={`rounded-2xl border border-[var(--cp-border)] bg-[var(--cp-bg-elevated)] p-4 ${className}`}
      aria-label={t('journeyProgress')}
    >
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold" style={{ color: 'var(--cp-text)' }}>
          {t('journeyProgress')}
        </p>
        <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
          {progress?.percent ?? 0}%
        </p>
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        {steps.map((step, i) => (
          <div key={step.key} className="flex min-w-0 flex-1 items-center gap-1 sm:gap-2">
            <div className="flex min-w-0 flex-1 flex-col items-center gap-1">
              <div
                className={`flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold ${
                  step.done
                    ? 'bg-[var(--cp-accent)] text-[var(--cp-accent-ink)]'
                    : 'bg-[var(--cp-bg-soft)] text-[var(--cp-muted)]'
                }`}
              >
                {step.done ? '✓' : i + 1}
              </div>
              {!compact && (
                <span className="truncate text-[10px] sm:text-xs" style={{ color: 'var(--cp-muted)' }}>
                  {labelMap[step.key] || step.label}
                </span>
              )}
            </div>
            {i < steps.length - 1 && (
              <div
                className="mb-4 h-1 flex-1 rounded-full sm:mb-5"
                style={{
                  background: step.done ? 'var(--cp-accent)' : 'var(--cp-border)',
                  minWidth: '0.5rem',
                }}
              />
            )}
          </div>
        ))}
      </div>
      <p className="mt-2 text-center text-[10px] sm:text-xs" style={{ color: 'var(--cp-faint)' }}>
        {t('booked')} → {t('visit')} → {t('rx')} → {t('paid')}
      </p>
      {showNextStep && nextStep?.to ? (
        <Link
          to={nextStep.to}
          className="mt-3 flex items-center justify-center gap-2 rounded-xl border border-[var(--cp-accent)]/30 bg-[var(--cp-accent)]/10 px-4 py-2.5 text-sm font-medium text-[var(--cp-accent)] hover:bg-[var(--cp-accent)]/15"
        >
          <span aria-hidden="true">{nextStep.icon}</span>
          <span>
            {t('nextStep') || 'Next'}: {nextStep.title}
          </span>
          <span aria-hidden="true">→</span>
        </Link>
      ) : null}
    </section>
  )
}

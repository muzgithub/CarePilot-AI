import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchCareProgress, fetchNextStep } from '../api/client'
import { useLanguage } from '../context/LanguageContext'
import Icon from './Icon'

const STEP_ICONS = { booked: 'calendar', visit: 'stethoscope', rx: 'pill', paid: 'card' }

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
  const currentIndex = steps.findIndex((step) => !step.done)

  return (
    <section className={`cp-journey ${compact ? 'is-compact' : ''} ${className}`.trim()} aria-label={t('journeyProgress')}>
      <div className="cp-journey-head">
        <p className="cp-journey-title">{t('journeyProgress')}</p>
        <p className="cp-journey-percent">{progress?.percent ?? 0}%</p>
      </div>
      <div className="cp-journey-track" aria-hidden="true">
        <span style={{ width: `${progress?.percent ?? 0}%` }} />
      </div>
      <ol className="cp-journey-steps">
        {steps.map((step, i) => {
          const state = step.done ? 'is-done' : i === currentIndex ? 'is-current' : ''
          return (
            <li key={step.key} className={`cp-journey-step ${state}`.trim()} aria-current={i === currentIndex ? 'step' : undefined}>
              <span className="cp-journey-step-icon" aria-hidden="true">
                <Icon name={step.done ? 'check' : STEP_ICONS[step.key] || 'clipboard'} size={16} />
              </span>
              <span className="cp-journey-step-text">
                <span className="cp-journey-step-num">{i + 1}</span>
                {!compact && <span className="cp-journey-step-label">{labelMap[step.key] || step.label}</span>}
              </span>
            </li>
          )
        })}
      </ol>
      <p className="cp-journey-flow">
        {t('booked')} → {t('visit')} → {t('rx')} → {t('paid')}
      </p>
      {showNextStep && nextStep?.to ? (
        <Link to={nextStep.to} className="cp-journey-next">
          <Icon name={nextStep.icon} size={16} />
          <span>
            {t('nextStep') || 'Next'}: {nextStep.title}
          </span>
          <Icon name="arrowRight" size={15} />
        </Link>
      ) : null}
    </section>
  )
}


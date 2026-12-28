import Icon from './Icon'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { fetchNextStep } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

export default function NextStepBanner({ className = '' }) {
  const { user } = useAuth()
  const { t } = useLanguage()
  const location = useLocation()
  const [payload, setPayload] = useState(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    setHidden(false)
    let active = true
    fetchNextStep(undefined, location.pathname)
      .then((res) => {
        if (active) setPayload(res?.data ?? null)
      })
      .catch(() => {
        if (active) setPayload(null)
      })
    return () => {
      active = false
    }
  }, [location.pathname, user?.role])

  const next = payload?.next_step
  if (!next || hidden) return null

  // Don't show banner when user is already on the target page
  if (location.pathname === next.to || location.pathname.startsWith(`${next.to}/`)) {
    return null
  }

  return (
    <section
      className={`cp-next-step-banner ${className}`.trim()}
      aria-label={t('nextStep') || 'Suggested next step'}
    >
      <div className="cp-next-step-inner">
        <span className="cp-next-step-icon" aria-hidden="true">
          <Icon name={next.icon || 'spark'} size={20} />
        </span>
        <div className="cp-next-step-copy">
          <p className="cp-next-step-kicker">
            {next.ai_enabled ? <><Icon name="spark" size={12} /> AI-guided · </> : ''}
            {t('nextStep') || 'Suggested next step'}
          </p>
          <p className="cp-next-step-title">
            {next.title}
          </p>
          <p className="cp-next-step-hint">{next.hint}</p>
        </div>
        <div className="cp-next-step-actions">
          <Link to={next.to} className="cp-btn cp-btn-primary cp-next-step-cta">
            {t('continue') || 'Continue'} →
          </Link>
          <button
            type="button"
            className="cp-btn cp-next-step-dismiss"
            onClick={() => setHidden(true)}
            aria-label={t('dismiss') || 'Dismiss'}
          >
            <Icon name="close" size={14} />
          </button>
        </div>
      </div>
    </section>
  )
}

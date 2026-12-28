import Icon from './Icon'
import { useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { fetchNextStep } from '../api/client'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

/**
 * In-page AI next-step panel — shows guidance even when the global banner hides
 * because the user is already on the target route.
 */
export default function PageNextStep({
  patientId,
  variant = 'inline',
  className = '',
  showSecondary = true,
}) {
  const { user } = useAuth()
  const { t } = useLanguage()
  const location = useLocation()
  const [payload, setPayload] = useState(null)
  const [hidden, setHidden] = useState(false)

  useEffect(() => {
    setHidden(false)
    let active = true
    fetchNextStep(patientId, location.pathname)
      .then((res) => {
        if (active) setPayload(res?.data ?? null)
      })
      .catch(() => {
        if (active) setPayload(null)
      })
    return () => {
      active = false
    }
  }, [location.pathname, patientId, user?.role])

  if (hidden || !payload) return null

  const display =
    payload.on_target_page && payload.in_page_action
      ? payload.in_page_action
      : payload.page_hint || (payload.on_target_page ? payload.next_step : null)

  if (!display?.title) return null

  const isCompact = variant === 'compact'
  const rootClass = [
    'cp-page-next-step',
    isCompact ? 'cp-page-next-step-compact' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <section className={rootClass} aria-label={t('nextStep') || 'Suggested action'}>
      <div className="cp-page-next-step-inner">
        <div className="cp-page-next-step-copy">
          {!isCompact && (
            <p className="cp-next-step-kicker">
              {display.ai_enabled ? <><Icon name="spark" size={12} /> AI-guided · </> : ''}
              {payload.on_target_page ? 'On this page' : t('nextStep') || 'Suggested action'}
            </p>
          )}
          <p className={isCompact ? 'text-sm font-medium' : 'cp-next-step-title'}>
            <Icon name={display.icon} size={16} className="cp-inline-icon" />
            {display.title}
          </p>
          {display.hint && (
            <p className={isCompact ? 'text-xs mt-1' : 'cp-next-step-hint'} style={{ color: 'var(--cp-muted)' }}>
              {display.hint}
            </p>
          )}
        </div>
        <div className="cp-page-next-step-actions">
          {display.to && (
            <Link to={display.to} className="cp-btn cp-btn-primary cp-next-step-cta text-sm">
              {t('continue') || 'Continue'} →
            </Link>
          )}
          {!isCompact && (
            <button
              type="button"
              className="cp-btn cp-next-step-dismiss"
              onClick={() => setHidden(true)}
              aria-label={t('dismiss') || 'Dismiss'}
            >
              <Icon name="close" size={14} />
            </button>
          )}
        </div>
      </div>

      {showSecondary && (payload.secondary_actions || []).length > 0 && !isCompact && (
        <div className="cp-page-next-step-secondary">
          {(payload.secondary_actions || []).map((action) => (
            <Link key={`${action.to}-${action.title}`} to={action.to} className="cp-page-next-step-chip">
              <Icon name={action.icon} size={13} className="cp-inline-icon" />{action.title}
            </Link>
          ))}
        </div>
      )}
    </section>
  )
}

import { useEffect, useState } from 'react'
import { DEMO_ACCOUNTS, ROLE_META, roleForStep } from '../demo/tours'
import { useDemoTour } from '../context/DemoTourContext'
import { useLanguage } from '../context/LanguageContext'
import { dt } from '../data/demoI18n'

function JourneyMap({ stages, currentStage }) {
  const unique = []
  stages.forEach((s) => {
    if (s && !unique.includes(s)) unique.push(s)
  })
  const currentIdx = Math.max(0, unique.indexOf(currentStage))

  return (
    <div className="demo-map" aria-hidden="true">
      {unique.map((stage, i) => {
        const state = i < currentIdx ? 'done' : i === currentIdx ? 'now' : 'todo'
        return (
          <div key={stage} className={`demo-map-step is-${state}`}>
            <span className="demo-map-dot">{i + 1}</span>
            <span className="demo-map-label">{stage}</span>
            {i < unique.length - 1 && <span className="demo-map-line" />}
          </div>
        )
      })}
    </div>
  )
}

function RoleBadge({ roleKey, lang }) {
  const meta = ROLE_META[roleKey] || ROLE_META.system
  return (
    <span className="demo-role-badge" style={{ '--role-color': meta.color }}>
      <span className="demo-role-dot" />
      {dt('viewingAs', lang, { role: meta.label })}
    </span>
  )
}

export default function DemoTourOverlay() {
  const {
    pickerOpen,
    closePicker,
    startTour,
    stopTour,
    next,
    back,
    active,
    busy,
    error,
    tour,
    step,
    stepIndex,
    total,
    isLast,
    tours,
    openPicker,
    viewerRole,
    canSwitchRoles,
  } = useDemoTour()
  const { lang } = useLanguage()
  const [minimized, setMinimized] = useState(false)

  useEffect(() => {
    if (!active) setMinimized(false)
  }, [active])

  useEffect(() => {
    if (!active && !pickerOpen) return
    function onKeyDown(e) {
      const tag = e.target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.key === 'Escape') {
        if (pickerOpen) closePicker()
        else if (active && !minimized) setMinimized(true)
      } else if (active && !minimized && !busy) {
        if (e.key === 'ArrowRight') next()
        else if (e.key === 'ArrowLeft' && stepIndex > 0) back()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, pickerOpen, minimized, busy, stepIndex, next, back, closePicker])

  const roleKey = roleForStep(step)
  const roleMeta = ROLE_META[roleKey] || ROLE_META.system
  const account = step?.asRole ? DEMO_ACCOUNTS[step.asRole] : null
  const mapStages = tour?.steps?.map((s) => s.stage).filter(Boolean) || tour?.storyLine || []
  const viewerLabel = ROLE_META[viewerRole]?.label || dt('guest', lang)

  return (
    <>
      {pickerOpen && (
        <div className="demo-backdrop" role="presentation" onClick={closePicker}>
          <div
            className="demo-panel demo-panel-rich"
            role="dialog"
            aria-labelledby="demo-picker-title"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="demo-panel-head">
              <div>
                <p className="demo-kicker">{dt('pickerKicker', lang)}</p>
                <h2 id="demo-picker-title">{dt('pickerTitle', lang)}</h2>
                <p className="demo-sub">
                  {canSwitchRoles
                    ? dt('pickerSubAdmin', lang, { role: viewerLabel })
                    : dt('pickerSubRole', lang, { role: viewerLabel })}
                </p>
              </div>
              <button type="button" className="cp-btn" onClick={closePicker}>
                {dt('close', lang)}
              </button>
            </div>

            {canSwitchRoles && (
              <div className="demo-flow-preview" aria-hidden="true">
                <span>{dt('flowSick', lang)}</span>
                <span className="demo-flow-arrow">→</span>
                <span>{dt('flowSuggest', lang)}</span>
                <span className="demo-flow-arrow">→</span>
                <span>{dt('flowBook', lang)}</span>
                <span className="demo-flow-arrow">→</span>
                <span>{dt('flowDoctor', lang)}</span>
                <span className="demo-flow-arrow">→</span>
                <span>{dt('flowMedicine', lang)}</span>
                <span className="demo-flow-arrow">→</span>
                <span>{dt('flowPay', lang)}</span>
              </div>
            )}

            <p className="demo-pick-label">{canSwitchRoles ? dt('pickStory', lang) : dt('yourDemo', lang)}</p>
            <div className="demo-tour-grid">
              {tours.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`demo-tour-card${t.id === 'full' ? ' is-featured' : ''}`}
                  disabled={busy}
                  onClick={() => startTour(t.id)}
                >
                  <div className="demo-tour-card-top">
                    <span className="demo-tour-label">{t.label}</span>
                    <span className="demo-tour-meta">{t.minutes}</span>
                  </div>
                  <span className="demo-tour-audience">{t.audience}</span>
                  <span className="demo-tour-blurb">{t.blurb}</span>
                  {t.storyLine && (
                    <div className="demo-mini-map">
                      {t.storyLine.map((s, i) => (
                        <span key={s}>
                          {s}
                          {i < t.storyLine.length - 1 ? ' → ' : ''}
                        </span>
                      ))}
                    </div>
                  )}
                </button>
              ))}
            </div>

            <p className="demo-footnote">
              {canSwitchRoles
                ? dt('footnoteAdmin', lang)
                : dt('footnoteRole', lang, { role: viewerLabel })}
            </p>
          </div>
        </div>
      )}

      {active && step && minimized && (
        <div
          className="demo-coach flex items-center justify-between gap-3"
          role="dialog"
          aria-label="Demo guide minimized"
          style={{ '--role-color': roleMeta.color, padding: '0.65rem 0.9rem' }}
        >
          <div className="min-w-0">
            <p className="demo-kicker truncate">
              {dt('stepOf', lang, { current: stepIndex + 1, total })} · {step.title}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button type="button" className="cp-btn cp-btn-primary" onClick={() => setMinimized(false)}>
              Expand
            </button>
            <button type="button" className="cp-btn" onClick={stopTour} disabled={busy}>
              {dt('exit', lang)}
            </button>
          </div>
        </div>
      )}

      {active && step && !minimized && (
        <div
          className="demo-coach demo-coach-rich"
          role="dialog"
          aria-live="polite"
          aria-label="Demo guide"
          style={{ '--role-color': roleMeta.color }}
        >
          <div className="demo-coach-top">
            <div>
              <p className="demo-kicker">
                {tour.label} · {dt('stepOf', lang, { current: stepIndex + 1, total })} · Read-only demo
              </p>
              <h3>{step.title}</h3>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                className="cp-btn"
                onClick={() => setMinimized(true)}
                title="Minimize guide to inspect the page"
              >
                Minimize
              </button>
              <button type="button" className="cp-btn" onClick={stopTour} disabled={busy}>
                {dt('exit', lang)}
              </button>
            </div>
          </div>

          <RoleBadge roleKey={canSwitchRoles ? roleKey : viewerRole || roleKey} lang={lang} />

          {busy ? (
            <p className="demo-switching">{dt('pleaseWait', lang, { role: roleMeta.label })}</p>
          ) : (
            canSwitchRoles &&
            account && (
              <p className="demo-account-chip">
                {dt('signedIn', lang)} <strong>{account.email}</strong>
              </p>
            )
          )}

          <JourneyMap stages={mapStages} currentStage={step.stage || mapStages[stepIndex]} />

          <p className="demo-body">{step.body}</p>

          {(step.lookFor || step.action) && (
            <div className="demo-callouts">
              {step.lookFor && (
                <div className="demo-callout">
                  <p className="demo-callout-title">{dt('lookHere', lang)}</p>
                  <p>{step.lookFor}</p>
                </div>
              )}
              {step.action && (
                <div className="demo-callout is-action">
                  <p className="demo-callout-title">{dt('whatToDo', lang)}</p>
                  <p>{step.action}</p>
                </div>
              )}
            </div>
          )}

          {error && <p className="demo-error">{error}</p>}

          <div className="demo-progress" aria-hidden="true">
            <div style={{ width: `${((stepIndex + 1) / total) * 100}%` }} />
          </div>

          <div className="demo-actions">
            <button type="button" className="cp-btn" onClick={back} disabled={busy || stepIndex === 0}>
              {dt('back', lang)}
            </button>
            {canSwitchRoles && (
              <button type="button" className="cp-btn" onClick={openPicker} disabled={busy}>
                {dt('otherStories', lang)}
              </button>
            )}
            <button type="button" className="cp-btn cp-btn-primary demo-next" onClick={next} disabled={busy}>
              {isLast ? dt('finishDemo', lang) : dt('next', lang)}
            </button>
          </div>
          <p className="mt-2 text-center text-[11px]" style={{ color: 'var(--cp-faint)' }}>
            Tip: Use ← / → arrow keys to move between steps · Esc to minimize
          </p>
        </div>
      )}
    </>
  )
}

export function RunDemoButton({ className = '', variant = 'primary' }) {
  const { openPicker, active } = useDemoTour()
  const { t } = useLanguage()
  return (
    <button
      type="button"
      className={`${variant === 'primary' ? 'cp-btn cp-btn-primary' : 'cp-btn'} cp-demo-btn ${className}`}
      onClick={openPicker}
    >
      {active ? t('demo').replace('▶ ', '') : t('demo')}
    </button>
  )
}

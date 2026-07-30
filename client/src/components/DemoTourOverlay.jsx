import { DEMO_ACCOUNTS, ROLE_META, roleForStep } from '../demo/tours'
import { useDemoTour } from '../context/DemoTourContext'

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

function RoleBadge({ roleKey }) {
  const meta = ROLE_META[roleKey] || ROLE_META.system
  return (
    <span className="demo-role-badge" style={{ '--role-color': meta.color }}>
      <span className="demo-role-dot" />
      Viewing as {meta.label}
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

  const roleKey = roleForStep(step)
  const roleMeta = ROLE_META[roleKey] || ROLE_META.system
  const account = step?.asRole ? DEMO_ACCOUNTS[step.asRole] : null
  const mapStages = tour?.steps?.map((s) => s.stage).filter(Boolean) || tour?.storyLine || []
  const viewerLabel = ROLE_META[viewerRole]?.label || 'Guest'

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
                <p className="demo-kicker">Easy story demo</p>
                <h2 id="demo-picker-title">Watch how CarePilot works</h2>
                <p className="demo-sub">
                  {canSwitchRoles ? (
                    <>
                      You are <strong>{viewerLabel}</strong>. You can open every demo. Full story
                      changes roles for you. Just press <strong>Next</strong>.
                    </>
                  ) : (
                    <>
                      You are <strong>{viewerLabel}</strong>. This demo is only for your job. Read
                      each step. Press <strong>Next</strong> when ready.
                    </>
                  )}
                </p>
              </div>
              <button type="button" className="cp-btn" onClick={closePicker}>
                Close
              </button>
            </div>

            {canSwitchRoles && (
              <div className="demo-flow-preview" aria-hidden="true">
                <span>Sick</span>
                <span className="demo-flow-arrow">→</span>
                <span>AI help</span>
                <span className="demo-flow-arrow">→</span>
                <span>Doctor</span>
                <span className="demo-flow-arrow">→</span>
                <span>Medicine</span>
                <span className="demo-flow-arrow">→</span>
                <span>Pay</span>
              </div>
            )}

            <p className="demo-pick-label">
              {canSwitchRoles ? 'Pick a story' : 'Your demo'}
            </p>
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
                ? 'Demo logins · Password@123 · patient / doctor / admin / medical @carepilot.local · book prefills after assign'
                : `Staying signed in as ${viewerLabel}. Press Next to follow along.`}
            </p>
          </div>
        </div>
      )}

      {active && step && (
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
                {tour.label} · Step {stepIndex + 1} of {total}
              </p>
              <h3>{step.title}</h3>
            </div>
            <button type="button" className="cp-btn" onClick={stopTour} disabled={busy}>
              Exit
            </button>
          </div>

          <RoleBadge roleKey={canSwitchRoles ? roleKey : viewerRole || roleKey} />

          {busy ? (
            <p className="demo-switching">Please wait… signing in as {roleMeta.label}</p>
          ) : (
            canSwitchRoles &&
            account && (
              <p className="demo-account-chip">
                Signed in: <strong>{account.email}</strong>
              </p>
            )
          )}

          <JourneyMap stages={mapStages} currentStage={step.stage || mapStages[stepIndex]} />

          <p className="demo-body">{step.body}</p>

          {(step.lookFor || step.action) && (
            <div className="demo-callouts">
              {step.lookFor && (
                <div className="demo-callout">
                  <p className="demo-callout-title">Look here</p>
                  <p>{step.lookFor}</p>
                </div>
              )}
              {step.action && (
                <div className="demo-callout is-action">
                  <p className="demo-callout-title">What to do</p>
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
              Back
            </button>
            {canSwitchRoles && (
              <button type="button" className="cp-btn" onClick={openPicker} disabled={busy}>
                Other stories
              </button>
            )}
            <button type="button" className="cp-btn cp-btn-primary demo-next" onClick={next} disabled={busy}>
              {isLast ? 'Finish demo' : 'Next →'}
            </button>
          </div>
        </div>
      )}
    </>
  )
}

export function RunDemoButton({ className = '', variant = 'primary' }) {
  const { openPicker, active } = useDemoTour()
  return (
    <button
      type="button"
      className={`${variant === 'primary' ? 'cp-btn cp-btn-primary' : 'cp-btn'} ${className}`}
      onClick={openPicker}
    >
      {active ? 'Demo guide' : '▶ Watch demo'}
    </button>
  )
}

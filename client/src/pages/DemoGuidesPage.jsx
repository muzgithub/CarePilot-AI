import { Link, useNavigate, useParams } from 'react-router-dom'
import CarePilotLogo from '../components/CarePilotLogo'
import { RunDemoButton } from '../components/DemoTourOverlay'
import { DEMO_DOCS, getDemoDoc } from '../data/demoDocs'

export default function DemoGuidesPage() {
  const { docId } = useParams()
  const navigate = useNavigate()
  const doc = getDemoDoc(docId || 'all')

  return (
    <main className="cp-shell min-h-screen px-4 py-8 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <CarePilotLogo to="/" size={34} subtitle="Demo Documentation" />
          <div className="flex flex-wrap items-center gap-2">
            <RunDemoButton variant="secondary" />
            <button type="button" className="cp-btn" onClick={() => window.print()}>
              Print / Save PDF
            </button>
            <Link to="/login" className="cp-btn cp-btn-primary">
              ← Back to Sign in
            </Link>
          </div>
        </header>

        <nav className="flex flex-wrap gap-2" aria-label="Demo documentation selector">
          {DEMO_DOCS.map((item) => {
            const active = item.id === doc.id
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigate(`/demo-guides/${item.id}`)}
                className={`cp-btn ${active ? 'cp-btn-primary' : ''}`}
              >
                {item.shortLabel}
              </button>
            )
          })}
        </nav>

        <article className="cp-card cp-erp-form-card space-y-6 p-6 sm:p-8">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="cp-badge"
                style={{ borderColor: doc.accent, color: doc.accent }}
              >
                {doc.badge}
              </span>
              <span className="cp-badge">Read-only demo mode</span>
            </div>
            <h1 className="text-2xl font-bold" style={{ color: 'var(--cp-text)' }}>
              {doc.title}
            </h1>
            <p className="text-sm leading-relaxed" style={{ color: 'var(--cp-muted)' }}>
              {doc.summary}
            </p>
          </div>

          {doc.account ? (
            <div
              className="rounded-xl border p-4 text-sm"
              style={{
                borderColor: 'var(--cp-border)',
                background: 'var(--cp-surface-2)',
              }}
            >
              <p className="font-semibold" style={{ color: 'var(--cp-text)' }}>
                Demo Login Credentials
              </p>
              <p className="mt-1" style={{ color: 'var(--cp-muted)' }}>
                Email: <code className="font-mono">{doc.account.email}</code> · Password:{' '}
                <code className="font-mono">{doc.account.password}</code>
              </p>
            </div>
          ) : null}

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide" style={{ color: 'var(--cp-faint)' }}>
              Application Flow
            </p>
            <div className="flex flex-wrap items-center gap-2 text-xs">
              {doc.flow.map((step, i) => (
                <span key={step} className="inline-flex items-center gap-2">
                  <span
                    className="rounded-lg border px-2.5 py-1 font-medium"
                    style={{
                      borderColor: 'var(--cp-border)',
                      background: 'var(--cp-surface-2)',
                      color: 'var(--cp-text)',
                    }}
                  >
                    {step}
                  </span>
                  {i < doc.flow.length - 1 ? (
                    <span style={{ color: 'var(--cp-faint)' }}>→</span>
                  ) : null}
                </span>
              ))}
            </div>
          </div>

          <div className="space-y-4">
            {doc.sections.map((section) => (
              <section
                key={section.heading}
                className="rounded-xl border p-4 space-y-2"
                style={{
                  borderColor: 'var(--cp-border)',
                  background: 'var(--cp-surface-2)',
                }}
              >
                <h2 className="text-base font-semibold" style={{ color: 'var(--cp-text)' }}>
                  {section.heading}
                </h2>
                <ul className="list-disc space-y-1.5 pl-5 text-sm" style={{ color: 'var(--cp-muted)' }}>
                  {section.points.map((pt) => (
                    <li key={pt}>{pt}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>

          <div
            className="cp-alert text-xs"
            style={{
              borderColor: 'var(--cp-warn-border)',
              background: 'var(--cp-warn-bg)',
              color: 'var(--cp-warn-text)',
            }}
          >
            CarePilot AI provides care navigation and clinic workflow management — not a medical
            diagnosis. Demo accounts (*@carepilot.local) are read-only; register or sign in with a
            real account to create or edit records.
          </div>
        </article>
      </div>
    </main>
  )
}

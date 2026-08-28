import { Link } from 'react-router-dom'

/** Catch-all for unknown /app routes. */
export default function ComingSoonPage({ title = 'Page not found' }) {
  return (
    <main className="mx-auto max-w-lg px-4 py-16 text-center sm:px-6">
      <p className="text-xs uppercase tracking-wide" style={{ color: 'var(--cp-muted)' }}>
        404
      </p>
      <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
      <p className="mt-3" style={{ color: 'var(--cp-muted)' }}>
        That screen is not part of CarePilot. Use the top navigation menu or return home
        to continue your care journey.
      </p>
      <Link to="/app/home" className="cp-btn cp-btn-primary mt-8 inline-flex px-6 py-3">
        Back to home
      </Link>
    </main>
  )
}

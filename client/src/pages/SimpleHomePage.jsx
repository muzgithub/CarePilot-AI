import { Link } from 'react-router-dom'
import { RunDemoButton } from '../components/DemoTourOverlay'
import { useAuth } from '../context/AuthContext'
import { homeCardsForRole } from '../utils/roleHome'

export default function SimpleHomePage() {
  const { user } = useAuth()
  const cards = homeCardsForRole(user?.role)
  const greeting =
    user?.role === 'patient'
      ? 'What would you like to do?'
      : user?.role === 'doctor'
        ? 'Quick actions'
        : user?.role === 'medical'
          ? 'Medicines desk shortcuts'
          : 'Admin shortcuts'

  return (
    <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
      <div className="mb-8">
        <h1 className="text-2xl font-semibold sm:text-3xl">
          Hello{user?.full_name ? `, ${user.full_name.split(' ')[0]}` : ''}
        </h1>
        <p className="mt-2" style={{ color: 'var(--cp-muted)' }}>
          Signed in as{' '}
          <span style={{ color: 'var(--cp-accent)', textTransform: 'capitalize' }}>{user?.role}</span>
          {' — '}
          {greeting}
        </p>
        <p className="mt-2 text-sm" style={{ color: 'var(--cp-faint)' }}>
          Clinic loop is live — ACL scoped lists, assign notifications, and book prefills included. Use ▶ Watch demo for your role.
        </p>
        <div className="mt-4">
          <RunDemoButton />
        </div>
      </div>

      <div className="grid gap-3">
        {cards.map((card) => (
          <Link
            key={card.to}
            to={card.to}
            className="block rounded-2xl border px-5 py-5 transition"
            style={
              card.primary
                ? {
                    borderColor: 'transparent',
                    background: 'var(--cp-accent)',
                    color: 'var(--cp-accent-ink)',
                  }
                : {
                    borderColor: 'var(--cp-border)',
                    background: 'var(--cp-bg-elevated)',
                    color: 'var(--cp-text)',
                  }
            }
          >
            <p className="text-lg font-semibold">{card.title}</p>
            <p
              className="mt-1 text-sm"
              style={{
                color: card.primary ? 'var(--cp-accent-ink)' : 'var(--cp-muted)',
                opacity: card.primary ? 0.85 : 1,
              }}
            >
              {card.hint}
            </p>
          </Link>
        ))}
      </div>

      <p className="mt-8 text-center text-xs" style={{ color: 'var(--cp-faint)' }}>
        This is guidance only — not a medical diagnosis. Please consult a licensed doctor.
      </p>
    </main>
  )
}

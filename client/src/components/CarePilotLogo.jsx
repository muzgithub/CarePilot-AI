import { Link } from 'react-router-dom'

/** CarePilot brand mark - cross + navigation dot (care + pilot). */
export function LogoMark({ size = 40, className = '' }) {
  const id = `cp-logo-grad-${size}`
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={id} x1="8" y1="8" x2="56" y2="56" gradientUnits="userSpaceOnUse">
          <stop stopColor="var(--cp-accent)" />
          <stop offset="1" stopColor="var(--cp-accent-2, #6366f1)" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="16" fill={`url(#${id})`} opacity="0.18" />
      <rect x="2" y="2" width="60" height="60" rx="16" stroke={`url(#${id})`} strokeWidth="2" opacity="0.45" />
      <path d="M32 16v32M20 28h24" stroke={`url(#${id})`} strokeWidth="4.5" strokeLinecap="round" />
      <path d="M42 36l10 10" stroke="var(--cp-accent)" strokeWidth="3" strokeLinecap="round" />
      <circle cx="44" cy="38" r="3.5" fill="var(--cp-accent-2, #818cf8)" />
    </svg>
  )
}

export default function CarePilotLogo({
  to = '/',
  size = 40,
  showText = true,
  subtitle,
  className = '',
  onClick,
}) {
  const inner = (
    <>
      <LogoMark size={size} />
      {showText ? (
        <span className="cp-logo-text">
          <span className="cp-logo-name">CarePilot</span>
          {subtitle ? <span className="cp-logo-sub">{subtitle}</span> : null}
        </span>
      ) : null}
    </>
  )

  const cls = `cp-logo ${className}`.trim()

  if (to) {
    return (
      <Link to={to} className={cls} onClick={onClick}>
        {inner}
      </Link>
    )
  }

  return (
    <span className={cls} role="img" aria-label="CarePilot">
      {inner}
    </span>
  )
}

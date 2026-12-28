import { useId } from 'react'
import { Link } from 'react-router-dom'

/** CarePilot brand mark - cross + navigation dot (care + pilot). */
export function LogoMark({ size = 40, className = '' }) {
  const id = `cp-logo-grad-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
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
          <stop stopColor="#0891b2" />
          <stop offset="1" stopColor="#6366f1" />
        </linearGradient>
      </defs>
      <rect x="2" y="2" width="60" height="60" rx="18" fill={`url(#${id})`} />
      <path d="M30 16v32M18 28h24" stroke="#ffffff" strokeWidth="5.5" strokeLinecap="round" />
      <path d="M41 37l9 9" stroke="#ffffff" strokeWidth="3.5" strokeLinecap="round" opacity="0.85" />
      <circle cx="43" cy="39" r="3.5" fill="#ffffff" />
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

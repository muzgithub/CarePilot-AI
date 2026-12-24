export default function GlassLoader({
  label = 'Loading…',
  variant = 'panel',
  rows = 4,
}) {
  if (variant === 'list') {
    return (
      <div
        className="cp-glass-loader cp-glass-loader--list"
        role="status"
        aria-live="polite"
        aria-busy="true"
        aria-label={label}
      >
        <div className="cp-glass-loader-card cp-glass-loader-card--list">
          <div className="cp-glass-loader-head">
            <span className="cp-glass-loader-orbit" aria-hidden="true" />
            <p className="cp-glass-loader-label">{label}</p>
          </div>
          <div className="cp-glass-loader-rows" aria-hidden="true">
            {Array.from({ length: rows }).map((_, idx) => (
              <div key={idx} className="cp-glass-loader-row" />
            ))}
          </div>
        </div>
      </div>
    )
  }

  const wrapClass = [
    'cp-glass-loader',
    variant === 'page' ? 'cp-glass-loader--page' : '',
    variant === 'inline' ? 'cp-glass-loader--inline' : '',
  ]
    .filter(Boolean)
    .join(' ')

  return (
    <div className={wrapClass} role="status" aria-live="polite" aria-busy="true" aria-label={label}>
      <div className="cp-glass-loader-card">
        <span className="cp-glass-loader-orbit" aria-hidden="true" />
        <p className="cp-glass-loader-label">{label}</p>
      </div>
    </div>
  )
}

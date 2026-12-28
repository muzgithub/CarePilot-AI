import { Link } from 'react-router-dom'
import Icon from './Icon'

export default function AppPageShell({
  title,
  subtitle,
  actions,
  breadcrumbs,
  children,
  className = '',
}) {
  return (
    <main className={`cp-app-page cp-erp-page ${className}`.trim()}>
      {breadcrumbs?.length ? (
        <nav className="cp-erp-breadcrumb" aria-label="Breadcrumb">
          {breadcrumbs.map((crumb, index) => {
            const isLast = index === breadcrumbs.length - 1
            return (
              <span key={`${crumb.label}-${index}`} className="cp-erp-breadcrumb-item">
                {index > 0 ? <span className="cp-erp-breadcrumb-sep">/</span> : null}
                {crumb.to && !isLast ? (
                  <Link to={crumb.to}>{crumb.label}</Link>
                ) : (
                  <span aria-current={isLast ? 'page' : undefined}>{crumb.label}</span>
                )}
              </span>
            )
          })}
        </nav>
      ) : null}

      <header className="cp-app-page-head cp-erp-page-head">
        <div>
          <h1 className="cp-app-page-title">{title}</h1>
          {subtitle ? <p className="cp-app-page-sub">{subtitle}</p> : null}
        </div>
        {actions ? <div className="cp-app-page-actions">{actions}</div> : null}
      </header>

      {children}
    </main>
  )
}

/** ERP-style KPI stat tile */
export function ErpKpiCard({ label, value, hint, icon, to, trend, tone = 'accent', className = '' }) {
  const cardClass = ['cp-erp-kpi-card', className].filter(Boolean).join(' ')
  const inner = (
    <>
      <div className="cp-erp-kpi-top">
        <p className="cp-erp-kpi-label">{label}</p>
        {icon ? (
          <span className={`cp-erp-kpi-icon cp-icon-tile is-${tone}`} aria-hidden="true">
            <Icon name={icon} />
          </span>
        ) : null}
      </div>
      <p className="cp-erp-kpi-value">{value}</p>
      {trend ? <span className="cp-erp-kpi-trend">{trend}</span> : null}
      {hint ? <p className="cp-erp-kpi-hint">{hint}</p> : null}
    </>
  )

  if (to) {
    return (
      <Link to={to} className={cardClass}>
        {inner}
      </Link>
    )
  }

  return <article className={cardClass}>{inner}</article>
}

import Icon from '../../components/Icon'
import { Link } from 'react-router-dom'
import { useHospitalSiteContent } from '../../hooks/useHospitalSiteContent'

export default function ServicesPage() {
  const { content: c } = useHospitalSiteContent()

  return (
    <>
      <section
        className="cp-public-page-hero cp-public-hero-clean"
      >
        <div className="cp-public-container cp-public-page-hero-inner">
          <p className="cp-public-kicker">{c.services.kicker}</p>
          <h1 className="cp-public-page-title">{c.services.title}</h1>
          <p className="cp-public-lead">{c.services.lead}</p>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container">
          <div className="cp-public-section-head">
            <div>
              <p className="cp-public-kicker">{c.services.departmentsKicker}</p>
              <h2 className="cp-public-section-title">{c.services.departmentsTitle}</h2>
            </div>
          </div>
          <div className="cp-public-grid-3">
            {c.departments.map((dept) => (
              <article key={dept.name} className="cp-public-dept-card cp-card p-5">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-2xl" aria-hidden="true">
                    <Icon name={dept.icon} size={22} />
                  </span>
                  <span className="cp-public-tag">{c.shared.opd}</span>
                </div>
                <h3 className="mt-3 text-lg font-semibold">{dept.name}</h3>
                <p className="cp-public-card-text mt-2">{dept.summary}</p>
                <Link to="/register" className="cp-btn mt-4 w-full text-sm">
                  {c.shared.bookAppointment}
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cp-public-section cp-public-section-soft">
        <div className="cp-public-container">
          <div className="cp-public-section-head">
            <div>
              <p className="cp-public-kicker">{c.services.platformKicker}</p>
              <h2 className="cp-public-section-title">{c.services.platformTitle}</h2>
            </div>
          </div>
          <div className="cp-public-grid-4">
            {c.hospitalServices.map((service) => (
              <article key={service.title} className="cp-public-service-card cp-card p-5">
                <span className="cp-public-tag">{service.tag}</span>
                <h3 className="mt-3 font-semibold">{service.title}</h3>
                <p className="cp-public-card-text mt-2">{service.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-grid-3">
          <article className="cp-card p-6">
            <h3 className="font-semibold">{c.services.emergencyTitle}</h3>
            <p className="cp-public-card-text mt-2">{c.services.emergencyText}</p>
          </article>
          <article className="cp-card p-6">
            <h3 className="font-semibold">{c.services.diagnosticsTitle}</h3>
            <p className="cp-public-card-text mt-2">{c.services.diagnosticsText}</p>
          </article>
          <article className="cp-card p-6">
            <h3 className="font-semibold">{c.services.billingTitle}</h3>
            <p className="cp-public-card-text mt-2">{c.services.billingText}</p>
          </article>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-cta cp-card p-8 text-center">
          <h2 className="cp-public-cta-title">{c.services.ctaTitle}</h2>
          <p className="cp-public-cta-lead">{c.services.ctaLead}</p>
          <div className="cp-public-actions cp-public-actions-center">
            <Link to="/register" className="cp-btn cp-btn-primary">
              {c.shared.startSymptomCheck}
            </Link>
            <Link to="/contact" className="cp-btn">
              {c.shared.contactHospital}
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

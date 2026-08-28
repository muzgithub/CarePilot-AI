import { Link } from 'react-router-dom'
import { useHospitalSiteContent } from '../../hooks/useHospitalSiteContent'

export default function AboutPage() {
  const { content: c } = useHospitalSiteContent()

  return (
    <>
      <section className="cp-public-page-hero cp-public-hero-clean">
        <div className="cp-public-container cp-public-page-hero-inner">
          <p className="cp-public-kicker">{c.about.kicker}</p>
          <h1 className="cp-public-page-title">{c.about.title}</h1>
          <p className="cp-public-lead">{c.about.lead}</p>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-split-grid">
          <article className="cp-card p-6 md:p-8">
            <h2 className="text-xl font-semibold">{c.about.missionTitle}</h2>
            <p className="cp-public-card-text mt-3">{c.about.missionText}</p>
          </article>
          <article className="cp-card p-6 md:p-8">
            <h2 className="text-xl font-semibold">{c.about.visionTitle}</h2>
            <p className="cp-public-card-text mt-3">{c.about.visionText}</p>
          </article>
        </div>
      </section>

      <section className="cp-public-section cp-public-section-soft">
        <div className="cp-public-container">
          <div className="cp-public-section-head">
            <div>
              <p className="cp-public-kicker">{c.about.valuesKicker}</p>
              <h2 className="cp-public-section-title">{c.about.valuesTitle}</h2>
            </div>
          </div>
          <div className="cp-public-grid-4">
            {c.hospitalValues.map((item) => (
              <article key={item.title} className="cp-public-value-card cp-card p-5">
                <h3 className="font-semibold">{item.title}</h3>
                <p className="cp-public-card-text mt-2">{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-split-grid cp-public-split-grid-wide">
          <div>
            <p className="cp-public-kicker">{c.about.facilitiesKicker}</p>
            <h2 className="cp-public-section-title">{c.about.facilitiesTitle}</h2>
            <ul className="mt-6 space-y-3 text-sm">
              {c.about.facilities.map((item) => (
                <li key={item} className="cp-public-check">
                  {item}
                </li>
              ))}
            </ul>
          </div>
          <div className="cp-card p-6 md:p-8">
            <h3 className="text-lg font-semibold">{c.about.journeyTitle}</h3>
            <ol className="mt-4 space-y-4">
              {c.careFlowSteps.map((step) => (
                <li key={step.step} className="flex gap-3 text-sm">
                  <span className="cp-public-flow-num shrink-0">{step.step}</span>
                  <div>
                    <p className="font-medium">{step.title}</p>
                    <p className="cp-public-card-text">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-cta cp-card p-8 text-center">
          <h2 className="cp-public-cta-title">{c.about.ctaTitle}</h2>
          <p className="cp-public-cta-lead">{c.about.ctaLead}</p>
          <div className="cp-public-actions cp-public-actions-center">
            <Link to="/services" className="cp-btn cp-btn-primary">
              {c.shared.ourServices}
            </Link>
            <Link to="/register" className="cp-btn">
              {c.shared.patientRegistration}
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

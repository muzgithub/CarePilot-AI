import { Link } from 'react-router-dom'
import { RunDemoButton } from '../../components/DemoTourOverlay'
import SiteImage from '../../components/SiteImage'
import { FEATURE_ICONS, imageFallback, imageSrc } from '../../data/siteAssets'
import { useHospitalSiteContent } from '../../hooks/useHospitalSiteContent'

const FEATURES = [
  { icon: FEATURE_ICONS.ai, key: 'AI care navigation' },
  { icon: FEATURE_ICONS.calendar, key: 'Online booking' },
  { icon: FEATURE_ICONS.rx, key: 'E-prescriptions' },
  { icon: FEATURE_ICONS.journey, key: 'Care journey' },
  { icon: FEATURE_ICONS.multilingual, key: 'Multilingual' },
  { icon: FEATURE_ICONS.secure, key: 'Secure portal' },
]

const TODAY_ICONS = ['🏥', '🚑', '💊', '📅']

export default function HomePage() {
  const { content: c } = useHospitalSiteContent()

  return (
    <>
      <section className="cp-public-hero cp-public-hero-clean">
        <div className="cp-public-container cp-public-hero-grid">
          <div className="cp-public-hero-copy">
            <p className="cp-public-kicker">{c.home.kicker}</p>
            <h1 className="cp-public-hero-title">{c.home.title}</h1>
            <p className="cp-public-lead">{c.home.lead}</p>
            <div className="cp-public-actions">
              <Link to="/register" className="cp-btn cp-btn-primary px-6 py-3">
                {c.shared.registerPatient}
              </Link>
              <RunDemoButton variant="secondary" />
              <Link to="/services" className="cp-btn px-6 py-3">
                {c.shared.viewServices}
              </Link>
            </div>
            <div className="cp-public-feature-strip">
              {FEATURES.map((f) => (
                <span key={f.key} className="cp-public-feature-chip" title={f.key}>
                  <span aria-hidden="true">{f.icon}</span>
                  {f.key}
                </span>
              ))}
            </div>
          </div>

          <div className="cp-public-hero-showcase">
            <div className="cp-public-hero-showcase-visual">
              <SiteImage
                src={imageSrc('heroBanner')}
                fallback={imageFallback('heroBanner')}
                alt="CarePilot appointment dashboard"
                className="cp-public-hero-showcase-art"
                loading="eager"
              />
              <div className="cp-public-hero-showcase-float cp-public-hero-showcase-float-a">
                <strong>{c.stats[0]?.value}</strong>
                <span>{c.stats[0]?.label}</span>
              </div>
              <div className="cp-public-hero-showcase-float cp-public-hero-showcase-float-b">
                <strong>{c.stats[1]?.value}</strong>
                <span>{c.stats[1]?.label}</span>
              </div>
            </div>

            <div className="cp-public-hero-showcase-body">
              <p className="cp-public-hero-showcase-kicker">{c.home.todayTitle}</p>
              <ul className="cp-public-hero-showcase-grid">
                {c.home.todayItems.map((item, index) => (
                  <li key={item} className="cp-public-hero-showcase-tile">
                    <span className="cp-public-hero-showcase-tile-icon" aria-hidden="true">
                      {TODAY_ICONS[index] ?? '✓'}
                    </span>
                    <span className="cp-public-hero-showcase-tile-text">{item}</span>
                  </li>
                ))}
              </ul>
              <Link to="/contact" className="cp-btn cp-btn-primary cp-public-hero-showcase-cta">
                {c.shared.findContact}
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container">
          <div className="cp-public-stats">
            {c.stats.map((item) => (
              <article key={item.label} className="cp-public-stat">
                <p className="cp-public-stat-value">{item.value}</p>
                <p className="cp-public-stat-label">{item.label}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-split">
          <div className="cp-public-split-media cp-public-illustration-wrap">
            <SiteImage
              src={imageSrc('hospitalLobby')}
              fallback={imageFallback('hospitalLobby')}
              alt="Hospital facilities"
              className="cp-public-illustration"
            />
          </div>
          <div>
            <p className="cp-public-kicker">{c.home.departmentsKicker}</p>
            <h2 className="cp-public-section-title">{c.home.departmentsTitle}</h2>
            <p className="cp-public-lead mt-3">
              Comprehensive departments with coordinated care navigation - from first visit to follow-up.
            </p>
            <Link to="/services" className="cp-btn cp-btn-primary mt-5">
              {c.shared.allServices}
            </Link>
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container">
          <div className="cp-public-grid-3">
            {c.departments.map((dept) => (
              <article key={dept.name} className="cp-public-dept-card cp-card p-5">
                <span className="cp-public-dept-icon" aria-hidden="true">
                  {dept.icon}
                </span>
                <h3 className="mt-3 text-lg font-semibold">{dept.name}</h3>
                <p className="cp-public-card-text">{dept.summary}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cp-public-section cp-public-section-soft">
        <div className="cp-public-container">
          <div className="cp-public-section-head">
            <div>
              <p className="cp-public-kicker">{c.home.flowKicker}</p>
              <h2 className="cp-public-section-title">{c.home.flowTitle}</h2>
            </div>
          </div>
          <div className="cp-public-flow">
            {c.careFlowSteps.map((item) => (
              <article key={item.step} className="cp-public-flow-step cp-card p-5">
                <span className="cp-public-flow-num">{item.step}</span>
                <h3 className="mt-3 font-semibold">{item.title}</h3>
                <p className="cp-public-card-text">{item.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-split cp-public-split-reverse">
          <div>
            <p className="cp-public-kicker">Expert team</p>
            <h2 className="cp-public-section-title">Doctors who guide your care journey</h2>
            <p className="cp-public-lead mt-3">
              Browse specialists, book as a guest, or sign in to manage appointments and prescriptions in one place.
            </p>
            <div className="cp-public-actions mt-5">
              <Link to="/doctors" className="cp-btn cp-btn-primary px-6 py-3">
                Meet our doctors
              </Link>
              <Link to="/book" className="cp-btn px-6 py-3">
                Book a visit
              </Link>
            </div>
          </div>
          <div className="cp-public-split-media cp-public-illustration-wrap">
            <SiteImage
              src={imageSrc('doctorTeam')}
              fallback={imageFallback('doctorTeam')}
              alt="Medical team"
              className="cp-public-illustration"
            />
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-cta cp-card p-8 text-center md:p-12">
          <h2 className="cp-public-cta-title">{c.home.ctaTitle}</h2>
          <p className="cp-public-cta-lead">{c.home.ctaLead}</p>
          <div className="cp-public-actions cp-public-actions-center">
            <Link to="/register" className="cp-btn cp-btn-primary px-6 py-3">
              {c.shared.getStarted}
            </Link>
            <Link to="/about" className="cp-btn px-6 py-3">
              {c.shared.aboutHospital}
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

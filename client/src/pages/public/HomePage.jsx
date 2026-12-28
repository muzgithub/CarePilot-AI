import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchPublicDoctors } from '../../api/client'
import heroCare from '../../assets/site/hero-care.jpg'
import heroDoctor from '../../assets/site/hero-doctor.jpg'
import DoctorPhoto from '../../components/DoctorPhoto'
import Icon from '../../components/Icon'
import { RunDemoButton } from '../../components/DemoTourOverlay'
import { DepartmentsVisual, DoctorsVisual } from '../../components/SiteVisuals'
import { FEATURE_ICONS } from '../../data/siteAssets'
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
const TODAY_TONES = ['info', 'bad', 'ok', 'warn']

function HeroTitle({ title }) {
  const text = String(title || '')
  const comma = text.indexOf(', ')
  if (comma > 0) {
    const from = ', from '
    const cut = comma + (text.startsWith(from, comma) ? from.length : 2)
    return (
      <>
        {text.slice(0, cut)}
        <span>{text.slice(cut)}</span>
      </>
    )
  }
  const dash = text.indexOf(' - ')
  if (dash > 0) {
    return (
      <>
        <span>{text.slice(0, dash)}</span>
        {text.slice(dash)}
      </>
    )
  }
  return text
}

function usePublicDoctors() {
  const [doctors, setDoctors] = useState([])

  useEffect(() => {
    let active = true
    fetchPublicDoctors()
      .then((res) => {
        if (active) setDoctors(res?.data?.items || [])
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return doctors
}

function HeroVisual({ stats, doctors }) {
  const [emergency, specialists] = stats
  const faces = doctors.filter((d) => d.photo_url).slice(0, 4)
  return (
    <div className="cp-hero-visual">
      <span className="cp-hero-backdrop" aria-hidden="true" />
      <div className="cp-hero-main">
        <img src={heroDoctor} alt="CarePilot doctor" fetchPriority="high" />
      </div>
      <div className="cp-hero-inset">
        <img src={heroCare} alt="Doctor examining a patient" />
      </div>
      {emergency ? (
        <div className="cp-hero-chip cp-hero-chip-top">
          <span className="cp-icon-tile is-bad" aria-hidden="true">
            <Icon name="pulse" size={18} />
          </span>
          <span>
            <strong>{emergency.value}</strong>
            <small>{emergency.label}</small>
          </span>
        </div>
      ) : null}
      {specialists ? (
        <Link to="/doctors" className="cp-hero-chip cp-hero-chip-bottom">
          {faces.length ? (
            <span className="cp-hero-faces" aria-hidden="true">
              {faces.map((d) => (
                <DoctorPhoto key={d.id} src={d.photo_url} name={d.full_name} className="cp-doctor-photo-sm" />
              ))}
            </span>
          ) : (
            <span className="cp-icon-tile is-info" aria-hidden="true">
              <Icon name="stethoscope" size={18} />
            </span>
          )}
          <span>
            <strong>{specialists.value}</strong>
            <small>{specialists.label}</small>
          </span>
        </Link>
      ) : null}
    </div>
  )
}

function DoctorPreview({ doctors, bookLabel }) {
  if (!doctors.length) return null

  return (
    <ul className="cp-row-list cp-public-doctor-preview">
      {doctors.slice(0, 3).map((doc) => (
        <li key={doc.id} className="cp-row">
          <DoctorPhoto src={doc.photo_url} name={doc.full_name} className="cp-doctor-photo-sm" />
          <div className="cp-row-main">
            <p className="cp-row-title">{doc.full_name}</p>
            <p className="cp-row-sub">
              {[doc.department, doc.consultation_fee ? `₹${Number(doc.consultation_fee).toFixed(0)}` : null]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
          <Link to="/book" className="cp-btn cp-btn-sm">
            {bookLabel}
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function HomePage() {
  const { content: c } = useHospitalSiteContent()
  const doctors = usePublicDoctors()

  return (
    <>
      <section className="cp-public-hero cp-public-hero-clean cp-hero">
        <div className="cp-public-container">
          <div className="cp-hero-grid">
            <div className="cp-public-hero-copy">
              <p className="cp-public-kicker">
                <Icon name="spark" size={14} />
                {c.home.kicker}
              </p>
              <h1 className="cp-public-hero-title">
                <HeroTitle title={c.home.title} />
              </h1>
              <p className="cp-public-lead">{c.home.lead}</p>
              <div className="cp-public-actions">
                <Link to="/register" className="cp-btn cp-btn-primary px-6 py-3">
                  {c.shared.registerPatient}
                  <Icon name="arrowRight" size={16} />
                </Link>
                <RunDemoButton variant="secondary" />
                <Link to="/services" className="cp-btn px-6 py-3">
                  {c.shared.viewServices}
                </Link>
              </div>
              <div className="cp-public-feature-strip">
                {FEATURES.map((f) => (
                  <span key={f.key} className="cp-public-feature-chip" title={f.key}>
                    <Icon name={f.icon} size={14} className="cp-accent-icon" />
                    {f.key}
                  </span>
                ))}
              </div>
            </div>
            <HeroVisual stats={c.stats} doctors={doctors} />
          </div>

          <div className="cp-hero-today">
            <div className="cp-hero-today-head">
              <p className="cp-hero-today-title">
                <span className="cp-hero-live" aria-hidden="true" />
                {c.home.todayTitle}
              </p>
              <Link to="/contact" className="cp-hero-today-link">
                {c.shared.findContact}
                <Icon name="arrowRight" size={15} />
              </Link>
            </div>
            <ul className="cp-hero-today-list">
              {c.home.todayItems.map((item, index) => {
                const [head, ...rest] = String(item).split(' · ')
                return (
                  <li key={item}>
                    <span className={`cp-icon-tile is-${TODAY_TONES[index % 4]}`} aria-hidden="true">
                      <Icon name={TODAY_ICONS[index] ?? 'check'} size={18} />
                    </span>
                    <span>
                      <strong>{head}</strong>
                      {rest.length ? <small>{rest.join(' · ')}</small> : null}
                    </span>
                  </li>
                )
              })}
            </ul>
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
          <DepartmentsVisual departments={c.departments} />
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
                  <Icon name={dept.icon} size={22} />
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
            <DoctorPreview doctors={doctors} bookLabel={c.nav?.guestBook || 'Book visit'} />
            <div className="cp-public-actions mt-5">
              <Link to="/doctors" className="cp-btn cp-btn-primary px-6 py-3">
                Meet our doctors
              </Link>
              <Link to="/book" className="cp-btn px-6 py-3">
                Book a visit
              </Link>
            </div>
          </div>
          <DoctorsVisual stats={c.stats} />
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

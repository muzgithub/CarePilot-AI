import { Link } from 'react-router-dom'
import hospitalPhoto from '../../assets/site/hospital.jpg'
import labPhoto from '../../assets/site/lab.jpg'
import pharmacyPhoto from '../../assets/site/pharmacy.jpg'
import receptionPhoto from '../../assets/site/reception.jpg'
import wardPhoto from '../../assets/site/ward.jpg'
import Icon from '../../components/Icon'
import { useHospitalSiteContent } from '../../hooks/useHospitalSiteContent'

const VALUE_ICONS = [
  ['heart', 'bad'],
  ['shield', 'ok'],
  ['link', 'info'],
  ['phone', 'warn'],
]
const FACILITY_ICONS = ['hospital', 'pulse', 'pill', 'flask', 'globe']
const GALLERY = [receptionPhoto, wardPhoto, pharmacyPhoto, labPhoto]
const GALLERY_LABELS = {
  en: ['Reception & OPD', 'Observation ward', 'Pharmacy', 'Laboratory'],
  hi: ['रिसेप्शन और ओपीडी', 'ऑब्ज़र्वेशन वार्ड', 'फार्मेसी', 'प्रयोगशाला'],
  ta: ['வரவேற்பு & OPD', 'கண்காணிப்பு வார்டு', 'மருந்தகம்', 'ஆய்வகம்'],
}

export default function AboutPage() {
  const { content: c, lang } = useHospitalSiteContent()
  const labels = GALLERY_LABELS[lang] || GALLERY_LABELS.en

  return (
    <>
      <section className="cp-public-page-hero cp-public-hero-clean">
        <div className="cp-public-container cp-public-page-hero-inner cp-public-split cp-about-hero">
          <div>
            <p className="cp-public-kicker">{c.about.kicker}</p>
            <h1 className="cp-public-page-title">{c.about.title}</h1>
            <p className="cp-public-lead">{c.about.lead}</p>
          </div>
          <div className="cp-site-frame">
            <img src={hospitalPhoto} alt={c.about.title} fetchPriority="high" />
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-split-grid">
          <article className="cp-card cp-about-mission p-6 md:p-8">
            <span className="cp-icon-tile cp-about-grad" aria-hidden="true">
              <Icon name="target" size={24} />
            </span>
            <div>
              <h2 className="text-xl font-semibold">{c.about.missionTitle}</h2>
              <p className="cp-public-card-text mt-3">{c.about.missionText}</p>
            </div>
          </article>
          <article className="cp-card cp-about-mission p-6 md:p-8">
            <span className="cp-icon-tile cp-about-grad" aria-hidden="true">
              <Icon name="eye" size={24} />
            </span>
            <div>
              <h2 className="text-xl font-semibold">{c.about.visionTitle}</h2>
              <p className="cp-public-card-text mt-3">{c.about.visionText}</p>
            </div>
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
            {c.hospitalValues.map((item, i) => {
              const [icon, tone] = VALUE_ICONS[i % VALUE_ICONS.length]
              return (
                <article key={item.title} className="cp-public-value-card cp-card p-5">
                  <span className={`cp-icon-tile is-${tone} mb-4`} aria-hidden="true">
                    <Icon name={icon} size={20} />
                  </span>
                  <h3 className="font-semibold">{item.title}</h3>
                  <p className="cp-public-card-text mt-2">{item.text}</p>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container">
          <p className="cp-public-kicker">{c.about.facilitiesKicker}</p>
          <h2 className="cp-public-section-title">{c.about.facilitiesTitle}</h2>
          <div className="cp-about-gallery">
            {GALLERY.map((src, i) => (
              <figure key={src} className="cp-site-frame">
                <img src={src} alt={labels[i]} loading="lazy" />
                <figcaption>{labels[i]}</figcaption>
              </figure>
            ))}
          </div>
          <div className="cp-public-split-grid cp-public-split-grid-wide cp-about-facilities-grid">
            <ul className="cp-about-facilities">
              {c.about.facilities.map((item, i) => (
                <li key={item}>
                  <span className="cp-icon-tile" aria-hidden="true">
                    <Icon name={FACILITY_ICONS[i % FACILITY_ICONS.length]} size={18} />
                  </span>
                  {item}
                </li>
              ))}
            </ul>
            <div className="cp-card cp-about-journey p-6 md:p-8">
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

import Icon from '../../components/Icon'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchPublicDoctors } from '../../api/client'
import DoctorPhoto from '../../components/DoctorPhoto'
import GlassLoader from '../../components/GlassLoader'
import { useHospitalSiteContent } from '../../hooks/useHospitalSiteContent'

const DEPT_ICONS = {
  Pulmonology: '🫁',
  Cardiology: '❤️',
  ENT: '👂',
  Orthopedics: '🦴',
  'General Medicine': '🧠',
  Pharmacy: '💊',
}

export default function DoctorsPublicPage() {
  const { content: c } = useHospitalSiteContent()
  const [doctors, setDoctors] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetchPublicDoctors()
      .then((res) => setDoctors(res?.data?.items || []))
      .catch((err) => setError(err?.response?.data?.message || err.message || 'Failed to load doctors'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <>
      <section className="cp-public-page-hero">
        <div className="cp-public-container cp-public-page-hero-inner">
          <p className="cp-public-kicker">{c.nav?.doctors || 'Our doctors'}</p>
          <h1 className="cp-public-page-title">{c.doctorsPage?.title || 'Meet our specialists'}</h1>
          <p className="cp-public-lead">
            {c.doctorsPage?.lead ||
              'Experienced clinicians across departments - view specialties, consultation fees, and weekly availability.'}
          </p>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container">
          {loading ? <GlassLoader variant="list" label="Loading doctors…" /> : null}
          {error ? <p className="cp-alert cp-alert-error">{error}</p> : null}

          <div className="cp-public-grid-3">
            {doctors.map((doc) => (
              <article key={doc.id} className="cp-doctor-card cp-card">
                <div className="cp-doctor-card-media">
                  <DoctorPhoto src={doc.photo_url} name={doc.full_name} />
                  <span className="cp-doctor-card-dept">
                    <Icon name={DEPT_ICONS[doc.department] || 'stethoscope'} size={14} />
                    {doc.department}
                  </span>
                </div>
                <div className="cp-doctor-card-body">
                  <h3 className="text-lg font-semibold">{doc.full_name}</h3>
                  <p className="cp-public-card-text">{doc.specialization}</p>
                  <p className="cp-doctor-card-fee">
                    <span>Consultation</span>
                    <strong>₹{Number(doc.consultation_fee || 0).toFixed(0)}</strong>
                  </p>
                  {doc.bio ? <p className="cp-public-card-text line-clamp-3">{doc.bio}</p> : null}
                  <ul className="cp-doctor-card-hours">
                    {(doc.working_hours || [])
                      .filter((h) => h.is_available)
                      .slice(0, 3)
                      .map((h) => (
                        <li key={h.day_of_week}>
                          <Icon name="clock" size={14} />
                          <span>
                            {h.day_of_week}: {h.start_time} - {h.end_time}
                          </span>
                        </li>
                      ))}
                  </ul>
                  <Link to="/book" className="cp-btn cp-btn-primary cp-doctor-card-cta">
                    {c.shared?.bookAppointment || 'Book appointment'}
                  </Link>
                </div>
              </article>
            ))}
          </div>

          {!loading && !doctors.length ? (
            <p className="cp-public-card-text">No doctors listed yet. Run server seed to populate demo doctors.</p>
          ) : null}
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-cta cp-card p-8 text-center">
          <h2 className="cp-public-cta-title">{c.doctorsPage?.ctaTitle || 'Need help choosing a doctor?'}</h2>
          <p className="cp-public-cta-lead">
            {c.doctorsPage?.ctaLead || 'Try our AI symptom check or book as a guest - no account required to request a visit.'}
          </p>
          <div className="cp-public-actions cp-public-actions-center">
            <Link to="/book" className="cp-btn cp-btn-primary">
              {c.guestBook?.title || 'Guest booking'}
            </Link>
            <Link to="/register" className="cp-btn">
              {c.shared?.registerPatient || 'Register as patient'}
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

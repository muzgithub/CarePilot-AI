import Icon from '../../components/Icon'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { submitContactEnquiry } from '../../api/client'
import { useHospitalSiteContent } from '../../hooks/useHospitalSiteContent'

export default function ContactPage() {
  const { content: c, t, lang } = useHospitalSiteContent()
  const [form, setForm] = useState({ full_name: '', phone: '', email: '', message: '' })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await submitContactEnquiry({ ...form, lang })
      setDone(true)
      setForm({ full_name: '', phone: '', email: '', message: '' })
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not send message')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <>
      <section
        className="cp-public-page-hero cp-public-hero-clean"
      >
        <div className="cp-public-container cp-public-page-hero-inner">
          <p className="cp-public-kicker">{c.contact.kicker}</p>
          <h1 className="cp-public-page-title">{c.contact.title}</h1>
          <p className="cp-public-lead">{c.contact.lead}</p>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-contact-grid">
          <div className="space-y-6">
            <article className="cp-card p-6">
              <h2 className="text-lg font-semibold">{c.contact.addressTitle}</h2>
              <p className="cp-public-card-text mt-3">{c.contactInfo.address}</p>
            </article>

            <article className="cp-card p-6">
              <h2 className="text-lg font-semibold">{c.contact.phoneTitle}</h2>
              <ul className="mt-3 space-y-2 text-sm cp-public-card-text">
                <li>
                  <strong style={{ color: 'var(--cp-text)' }}>{c.shared.general}:</strong> {c.contactInfo.phone}
                </li>
                <li>
                  <strong style={{ color: 'var(--cp-text)' }}>{c.emergency.label}:</strong> {c.contactInfo.emergency}
                </li>
                <li>
                  <strong style={{ color: 'var(--cp-text)' }}>{t('email')}:</strong> {c.contactInfo.email}
                </li>
              </ul>
            </article>

            <article className="cp-card p-6">
              <h2 className="text-lg font-semibold">{c.contact.hoursTitle}</h2>
              <ul className="mt-3 space-y-2">
                {c.contactInfo.hours.map((row) => (
                  <li key={row.day} className="cp-public-hours-row text-sm">
                    <span className="cp-public-card-text">{row.day}</span>
                    <span className="font-medium">{row.time}</span>
                  </li>
                ))}
              </ul>
            </article>
          </div>

          <div className="space-y-6">
            <article className="cp-public-map cp-card flex min-h-64 flex-col items-center justify-center p-8 text-center">
              <p className="cp-icon-tile cp-icon-tile-lg" aria-hidden="true">
                <Icon name="pin" size={28} />
              </p>
              <h2 className="mt-4 text-lg font-semibold">{c.contact.mapTitle}</h2>
              <p className="cp-public-card-text mt-2 max-w-sm">{c.contact.mapText}</p>
            </article>

            <form className="cp-card space-y-4 p-6" onSubmit={handleSubmit}>
              <h2 className="text-lg font-semibold">{c.contact.formTitle}</h2>
              {done ? (
                <p className="cp-alert cp-alert-success">{c.contact.formSuccess || 'Thank you - we received your message and will respond during OPD hours.'}</p>
              ) : (
                <p className="cp-public-card-text">{c.contact.formHint}</p>
              )}
              <label className="block text-sm">
                <span className="cp-public-card-text">{c.contact.fullName}</span>
                <input className="field mt-1" type="text" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} placeholder={c.contact.fullNamePlaceholder} />
              </label>
              <label className="block text-sm">
                <span className="cp-public-card-text">{c.contact.phone}</span>
                <input className="field mt-1" type="tel" required value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder={c.contact.phonePlaceholder} />
              </label>
              <label className="block text-sm">
                <span className="cp-public-card-text">{t('email')}</span>
                <input className="field mt-1" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@email.com" />
              </label>
              <label className="block text-sm">
                <span className="cp-public-card-text">{c.contact.message}</span>
                <textarea className="field mt-1 min-h-24" required value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder={c.contact.messagePlaceholder} />
              </label>
              {error ? <p className="cp-alert cp-alert-error">{error}</p> : null}
              <button type="submit" className="cp-btn cp-btn-primary w-full" disabled={submitting}>
                {submitting ? c.contact.formSubmitting || 'Sending...' : c.shared.submitEnquiry}
              </button>
            </form>
          </div>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container cp-public-cta cp-card p-8 text-center">
          <h2 className="cp-public-cta-title">{c.contact.ctaTitle}</h2>
          <p className="cp-public-cta-lead">{c.contact.ctaLead}</p>
          <div className="cp-public-actions cp-public-actions-center">
            <Link to="/login" className="cp-btn cp-btn-primary">
              {c.shared.patientSignIn}
            </Link>
            <Link to="/register" className="cp-btn">
              {c.shared.newPatientRegistration}
            </Link>
          </div>
        </div>
      </section>
    </>
  )
}

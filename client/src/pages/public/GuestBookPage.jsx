import { useState } from 'react'
import { Link } from 'react-router-dom'
import { submitGuestBooking } from '../../api/client'
import { useHospitalSiteContent } from '../../hooks/useHospitalSiteContent'

export default function GuestBookPage() {
  const { content: c, lang, t } = useHospitalSiteContent()
  const [form, setForm] = useState({
    full_name: '',
    phone: '',
    email: '',
    department: '',
    preferred_date: '',
    message: '',
  })
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setSubmitting(true)
    setError('')
    try {
      await submitGuestBooking({ ...form, lang })
      setDone(true)
    } catch (err) {
      setError(err?.response?.data?.message || err.message || 'Could not submit request')
    } finally {
      setSubmitting(false)
    }
  }

  const departments = c.departments || []

  if (done) {
    return (
      <section className="cp-public-section">
        <div className="cp-public-container max-w-xl cp-card p-8 text-center">
          <p className="text-4xl" aria-hidden="true">
            ✓
          </p>
          <h1 className="cp-public-page-title mt-4">{c.guestBook?.successTitle || 'Request received'}</h1>
          <p className="cp-public-lead">{c.guestBook?.successLead || 'Our front desk will call you to confirm your visit.'}</p>
          <div className="cp-public-actions cp-public-actions-center">
            <Link to="/" className="cp-btn">
              {c.nav?.home || 'Home'}
            </Link>
            <Link to="/register" className="cp-btn cp-btn-primary">
              {c.shared?.registerPatient || 'Create full patient account'}
            </Link>
          </div>
        </div>
      </section>
    )
  }

  return (
    <>
      <section className="cp-public-page-hero">
        <div className="cp-public-container cp-public-page-hero-inner">
          <p className="cp-public-kicker">{c.guestBook?.kicker || 'Guest booking'}</p>
          <h1 className="cp-public-page-title">{c.guestBook?.title || 'Book a visit without an account'}</h1>
          <p className="cp-public-lead">
            {c.guestBook?.lead ||
              'Submit your details and preferred department. Our team will confirm your appointment by phone.'}
          </p>
        </div>
      </section>

      <section className="cp-public-section">
        <div className="cp-public-container max-w-2xl">
          <form className="cp-card space-y-4 p-6 md:p-8" onSubmit={handleSubmit}>
            <label className="block text-sm">
              <span className="cp-public-card-text">{c.contact?.fullName || 'Full name'}</span>
              <input className="field mt-1" required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
            </label>
            <label className="block text-sm">
              <span className="cp-public-card-text">{c.contact?.phone || 'Phone'}</span>
              <input className="field mt-1" required type="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </label>
            <label className="block text-sm">
              <span className="cp-public-card-text">{t('email')}</span>
              <input className="field mt-1" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </label>
            <label className="block text-sm">
              <span className="cp-public-card-text">{c.guestBook?.department || 'Department'}</span>
              <select className="field mt-1" required value={form.department} onChange={(e) => setForm({ ...form, department: e.target.value })}>
                <option value="">Select department</option>
                {departments.map((d) => (
                  <option key={d.name} value={d.name}>
                    {d.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm">
              <span className="cp-public-card-text">{c.guestBook?.preferredDate || 'Preferred date'}</span>
              <input className="field mt-1" type="date" value={form.preferred_date} onChange={(e) => setForm({ ...form, preferred_date: e.target.value })} />
            </label>
            <label className="block text-sm">
              <span className="cp-public-card-text">{c.contact?.message || 'Message'}</span>
              <textarea className="field mt-1 min-h-24" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} placeholder={c.guestBook?.messagePlaceholder || 'Symptoms or notes (optional)'} />
            </label>
            {error ? <p className="cp-alert cp-alert-error">{error}</p> : null}
            <button type="submit" className="cp-btn cp-btn-primary w-full" disabled={submitting}>
              {submitting ? c.guestBook?.submitting || 'Submitting...' : c.guestBook?.submit || 'Request appointment'}
            </button>
            <p className="text-center text-xs" style={{ color: 'var(--cp-faint)' }}>
              {c.guestBook?.telemedicineNote || 'Telemedicine video visits - coming soon. In-person OPD available now.'}
            </p>
          </form>
        </div>
      </section>
    </>
  )
}

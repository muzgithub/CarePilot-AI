import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  createDoctor,
  fetchDoctor,
  removeDoctorPhoto,
  updateDoctor,
  updateDoctorWorkingHours,
  uploadDoctorPhoto,
} from '../api/client'
import DoctorPhoto from '../components/DoctorPhoto'
import GlassLoader from '../components/GlassLoader'
import Icon from '../components/Icon'
import { useAuth } from '../context/AuthContext'

const emptyForm = {
  full_name: '',
  email: '',
  password: '',
  phone: '',
  department: 'General Medicine',
  specialization: '',
  consultation_fee: 500,
  bio: '',
  is_active: true,
}

const defaultHours = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
].map((day) => ({
  day_of_week: day,
  start_time: '09:00',
  end_time: '17:00',
  is_available: !['saturday', 'sunday'].includes(day),
}))

const STAFF = ['admin', 'navigator']
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']

async function resizePhoto(file) {
  const bitmap = await createImageBitmap(file)
  const scale = Math.min(1, 800 / Math.max(bitmap.width, bitmap.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.round(bitmap.width * scale)
  canvas.height = Math.round(bitmap.height * scale)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
  bitmap.close?.()
  return canvas.toDataURL('image/jpeg', 0.85)
}

export default function DoctorFormPage() {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const navigate = useNavigate()
  const { user } = useAuth()
  const isStaff = STAFF.includes(user?.role)
  const [form, setForm] = useState(emptyForm)
  const [hours, setHours] = useState(defaultHours)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)
  const [savingHours, setSavingHours] = useState(false)
  const [photo, setPhoto] = useState(null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [photoNote, setPhotoNote] = useState('')

  useEffect(() => {
    if (isNew) return
    let active = true
    fetchDoctor(id)
      .then((res) => {
        if (!active) return
        const d = res?.data?.doctor
        if (!d) throw new Error('Doctor not found')
        setPhoto(d.photo_url || null)
        setForm({
          full_name: d.full_name || '',
          email: d.email || '',
          phone: d.phone || '',
          department: d.department || '',
          specialization: d.specialization || '',
          consultation_fee: d.consultation_fee ?? 0,
          bio: d.bio || '',
          is_active: Boolean(d.is_active),
        })
        if (Array.isArray(d.working_hours) && d.working_hours.length) {
          setHours(d.working_hours)
        }
      })
      .catch((err) => {
        if (active) {
          setMessage(err?.response?.data?.message || err.message || 'Failed to load doctor')
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [id, isNew])

  function updateField(key, value) {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  function updateHour(index, key, value) {
    setHours((prev) =>
      prev.map((row, i) => (i === index ? { ...row, [key]: value } : row)),
    )
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    setMessage('')
    try {
      const payload = {
        ...form,
        phone: form.phone || null,
        bio: form.bio || null,
        consultation_fee: Number(form.consultation_fee),
      }
      if (isNew) {
        if (!isStaff) {
          setMessage('Only admin/navigator can create doctors')
          return
        }
        if (!form.password || form.password.length < 8) {
          setErrors({ password: 'Login password is required (min 8 characters).' })
          setMessage('Validation failed')
          return
        }
        const res = await createDoctor(payload)
        const newId = res.data.doctor.id
        if (photo?.startsWith('data:')) {
          try {
            await uploadDoctorPhoto(newId, photo)
          } catch (err) {
            setPhotoNote(`Doctor created, but the photo was not saved: ${err?.response?.data?.message || err.message}`)
          }
        }
        navigate(`/app/doctors/${newId}`, { replace: true })
        return
      }
      delete payload.password
      await updateDoctor(id, payload)
      setMessage('Doctor updated successfully')
    } catch (err) {
      const apiErrors = err?.response?.data?.errors
      if (apiErrors) setErrors(apiErrors)
      setMessage(err?.response?.data?.message || err.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  async function handlePhoto(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!PHOTO_TYPES.includes(file.type)) {
      setPhotoNote('Upload a JPG, PNG or WebP image.')
      return
    }
    setPhotoBusy(true)
    setPhotoNote('')
    try {
      const dataUrl = await resizePhoto(file)
      if (isNew) {
        setPhoto(dataUrl)
        return
      }
      const res = await uploadDoctorPhoto(id, dataUrl)
      setPhoto(res?.data?.doctor?.photo_url || null)
      setPhotoNote('Photo updated')
    } catch (err) {
      setPhotoNote(err?.response?.data?.message || err.message || 'Photo upload failed')
    } finally {
      setPhotoBusy(false)
    }
  }

  async function handleRemovePhoto() {
    if (isNew) {
      setPhoto(null)
      return
    }
    setPhotoBusy(true)
    setPhotoNote('')
    try {
      await removeDoctorPhoto(id)
      setPhoto(null)
      setPhotoNote('Photo removed')
    } catch (err) {
      setPhotoNote(err?.response?.data?.message || err.message || 'Could not remove photo')
    } finally {
      setPhotoBusy(false)
    }
  }

  async function handleSaveHours() {
    if (isNew) {
      setMessage('Save the doctor profile first, then set working hours.')
      return
    }
    setSavingHours(true)
    setErrors({})
    setMessage('')
    try {
      const res = await updateDoctorWorkingHours(id, hours)
      setHours(res?.data?.doctor?.working_hours || hours)
      setMessage('Working hours updated')
    } catch (err) {
      const apiErrors = err?.response?.data?.errors
      if (apiErrors) setErrors(apiErrors)
      setMessage(err?.response?.data?.message || err.message || 'Hours update failed')
    } finally {
      setSavingHours(false)
    }
  }

  if (loading) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <GlassLoader variant="page" label="Loading doctor…" />
      </main>
    )
  }

  const readOnlyCore = !isStaff && !isNew

  return (
    <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{isNew ? 'Add doctor' : 'Manage doctor'}</h1>
        <Link to="/app/doctors" className="mt-2 inline-block text-sm text-teal-400 hover:underline">
          ← Back to doctors
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
      >
        <h2 className="text-sm font-medium text-slate-300">Profile</h2>
        <div className="cp-doctor-upload">
          <DoctorPhoto src={photo} name={form.full_name || 'Doctor'} className="cp-doctor-upload-preview" />
          <div className="cp-doctor-upload-copy">
            <p className="text-sm font-medium">Profile photo</p>
            <p className="text-xs" style={{ color: 'var(--cp-muted)' }}>
              Shown on the public Doctors page. JPG, PNG or WebP.
            </p>
            <div className="mt-2 flex flex-wrap gap-2">
              <label className={`cp-btn cp-btn-sm${photoBusy ? ' opacity-60' : ''}`}>
                <Icon name="upload" size={14} />
                {photoBusy ? 'Please wait…' : photo ? 'Change photo' : 'Upload photo'}
                <input
                  type="file"
                  accept={PHOTO_TYPES.join(',')}
                  className="sr-only"
                  disabled={photoBusy}
                  onChange={handlePhoto}
                />
              </label>
              {photo ? (
                <button type="button" className="cp-btn cp-btn-sm" disabled={photoBusy} onClick={handleRemovePhoto}>
                  Remove
                </button>
              ) : null}
            </div>
            {photoNote ? (
              <p className="mt-2 text-xs font-medium" role="status" style={{ color: 'var(--cp-accent)' }}>
                {photoNote}
              </p>
            ) : null}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" error={errors.full_name}>
            <input
              required
              disabled={readOnlyCore}
              value={form.full_name}
              onChange={(e) => updateField('full_name', e.target.value)}
              className="field"
            />
          </Field>
          <Field label="Email (login)" error={errors.email}>
            <input
              type="email"
              required
              disabled={readOnlyCore}
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              className="field"
            />
          </Field>
          {isNew && isStaff && (
            <Field label="Login password" error={errors.password}>
              <input
                required
                type="password"
                minLength={8}
                value={form.password}
                onChange={(e) => updateField('password', e.target.value)}
                className="field"
                placeholder="Doctor will use this to sign in"
              />
            </Field>
          )}
          <Field label="Phone" error={errors.phone}>
            <input
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              className="field"
            />
          </Field>
          <Field label="Department" error={errors.department}>
            <input
              required
              disabled={readOnlyCore}
              value={form.department}
              onChange={(e) => updateField('department', e.target.value)}
              className="field"
            />
          </Field>
          <Field label="Specialization" error={errors.specialization}>
            <input
              required
              value={form.specialization}
              onChange={(e) => updateField('specialization', e.target.value)}
              className="field"
            />
          </Field>
          <Field label="Consultation fee (₹)" error={errors.consultation_fee}>
            <input
              type="number"
              min="0"
              step="1"
              disabled={readOnlyCore}
              value={form.consultation_fee}
              onChange={(e) => updateField('consultation_fee', e.target.value)}
              className="field"
            />
          </Field>
        </div>
        <Field label="Bio" error={errors.bio}>
          <textarea
            rows={3}
            value={form.bio}
            onChange={(e) => updateField('bio', e.target.value)}
            className="field"
          />
        </Field>
        {isStaff && (
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => updateField('is_active', e.target.checked)}
            />
            Active doctor
          </label>
        )}
        <button
          type="submit"
          disabled={saving || photoBusy}
          className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
        >
          {saving ? 'Saving...' : isNew ? 'Create doctor' : 'Save profile'}
        </button>
      </form>

      {!isNew && (
        <section className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-medium text-slate-300">Working hours & availability</h2>
            <button
              type="button"
              onClick={handleSaveHours}
              disabled={savingHours}
              className="rounded-lg border border-slate-700 px-3 py-1.5 text-sm hover:border-teal-500 disabled:opacity-60"
            >
              {savingHours ? 'Saving...' : 'Save hours'}
            </button>
          </div>
          <div className="space-y-3">
            {hours.map((row, index) => (
              <div
                key={row.day_of_week}
                className="grid grid-cols-1 gap-3 rounded-xl border border-slate-800 bg-slate-950/40 p-3 sm:grid-cols-[120px_1fr_1fr_auto] sm:items-center"
              >
                <p className="text-sm capitalize text-slate-300">{row.day_of_week}</p>
                <input
                  type="time"
                  value={row.start_time}
                  disabled={!row.is_available}
                  onChange={(e) => updateHour(index, 'start_time', e.target.value)}
                  className="field"
                />
                <input
                  type="time"
                  value={row.end_time}
                  disabled={!row.is_available}
                  onChange={(e) => updateHour(index, 'end_time', e.target.value)}
                  className="field"
                />
                <label className="flex items-center gap-2 text-xs text-slate-400">
                  <input
                    type="checkbox"
                    checked={row.is_available}
                    onChange={(e) => updateHour(index, 'is_available', e.target.checked)}
                  />
                  Available
                </label>
              </div>
            ))}
          </div>
        </section>
      )}

      {message && <p className="text-sm text-teal-300">{message}</p>}
    </main>
  )
}

function Field({ label, error, children }) {
  return (
    <label className="block text-sm">
      <span className="text-slate-300">{label}</span>
      {children}
      {error && <span className="mt-1 block text-xs text-red-400">{error}</span>}
    </label>
  )
}

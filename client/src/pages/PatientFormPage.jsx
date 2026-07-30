import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { createPatient, fetchPatient, updatePatient } from '../api/client'
import { useAuth } from '../context/AuthContext'

const emptyForm = {
  full_name: '',
  email: '',
  phone: '',
  date_of_birth: '',
  gender: 'unspecified',
  blood_group: 'unknown',
  address: '',
  allergies: '',
  medical_history: '',
  is_active: true,
}

const STAFF = ['admin', 'navigator', 'doctor']

export default function PatientFormPage() {
  const { id } = useParams()
  const isNew = !id || id === 'new'
  const navigate = useNavigate()
  const { user } = useAuth()
  const isStaff = STAFF.includes(user?.role)
  const [form, setForm] = useState(emptyForm)
  const [errors, setErrors] = useState({})
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(!isNew)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (isNew) return
    let active = true
    fetchPatient(id)
      .then((res) => {
        if (!active) return
        const p = res?.data?.patient
        if (!p) throw new Error('Patient not found')
        setForm({
          full_name: p.full_name || '',
          email: p.email || '',
          phone: p.phone || '',
          date_of_birth: p.date_of_birth || '',
          gender: p.gender || 'unspecified',
          blood_group: p.blood_group || 'unknown',
          address: p.address || '',
          allergies: p.allergies || '',
          medical_history: p.medical_history || '',
          is_active: Boolean(p.is_active),
        })
      })
      .catch((err) => {
        if (active) {
          setMessage(err?.response?.data?.message || err.message || 'Failed to load patient')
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

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setErrors({})
    setMessage('')
    try {
      const payload = {
        ...form,
        phone: form.phone || null,
        date_of_birth: form.date_of_birth || null,
        address: form.address || null,
        allergies: form.allergies || null,
        medical_history: form.medical_history || null,
      }

      if (isNew) {
        if (!isStaff) {
          setMessage('Only staff can create patients')
          return
        }
        const res = await createPatient(payload)
        navigate(`/app/patients/${res.data.patient.id}`, { replace: true })
        return
      }

      await updatePatient(id, payload)
      setMessage('Patient updated successfully')
    } catch (err) {
      const apiErrors = err?.response?.data?.errors
      if (apiErrors) setErrors(apiErrors)
      setMessage(err?.response?.data?.message || err.message || 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return <main className="mx-auto max-w-3xl px-6 py-10 text-slate-400">Loading...</main>
  }

  const readOnlyCore = !isStaff && !isNew

  return (
    <main className="mx-auto max-w-3xl px-6 py-8 space-y-6">
      <div>
        <h1 className="text-2xl font-semibold">{isNew ? 'Add patient' : 'Edit patient'}</h1>
        <Link to="/app/patients" className="mt-2 inline-block text-sm text-teal-400 hover:underline">
          ← Back to patients
        </Link>
      </div>

      <form
        onSubmit={handleSubmit}
        className="space-y-4 rounded-2xl border border-slate-800 bg-slate-900/70 p-6"
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" error={errors.full_name}>
            <input
              required
              disabled={readOnlyCore}
              value={form.full_name}
              onChange={(e) => updateField('full_name', e.target.value)}
              className="field-input"
            />
          </Field>
          <Field label="Email" error={errors.email}>
            <input
              type="email"
              required
              disabled={readOnlyCore}
              value={form.email}
              onChange={(e) => updateField('email', e.target.value)}
              className="field-input"
            />
          </Field>
          <Field label="Phone" error={errors.phone}>
            <input
              value={form.phone}
              onChange={(e) => updateField('phone', e.target.value)}
              className="field-input"
            />
          </Field>
          <Field label="Date of birth" error={errors.date_of_birth}>
            <input
              type="date"
              disabled={readOnlyCore}
              value={form.date_of_birth}
              onChange={(e) => updateField('date_of_birth', e.target.value)}
              className="field-input"
            />
          </Field>
          <Field label="Gender" error={errors.gender}>
            <select
              disabled={readOnlyCore}
              value={form.gender}
              onChange={(e) => updateField('gender', e.target.value)}
              className="field-input"
            >
              <option value="unspecified">Unspecified</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </Field>
          <Field label="Blood group" error={errors.blood_group}>
            <select
              disabled={readOnlyCore}
              value={form.blood_group}
              onChange={(e) => updateField('blood_group', e.target.value)}
              className="field-input"
            >
              {['unknown', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                <option key={bg} value={bg}>
                  {bg}
                </option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Address" error={errors.address}>
          <textarea
            rows={2}
            value={form.address}
            onChange={(e) => updateField('address', e.target.value)}
            className="field-input"
          />
        </Field>
        <Field label="Allergies" error={errors.allergies}>
          <textarea
            rows={2}
            value={form.allergies}
            onChange={(e) => updateField('allergies', e.target.value)}
            className="field-input"
          />
        </Field>
        <Field label="Medical history" error={errors.medical_history}>
          <textarea
            rows={3}
            value={form.medical_history}
            onChange={(e) => updateField('medical_history', e.target.value)}
            className="field-input"
          />
        </Field>

        {isStaff && (
          <label className="flex items-center gap-2 text-sm text-slate-300">
            <input
              type="checkbox"
              checked={form.is_active}
              onChange={(e) => updateField('is_active', e.target.checked)}
            />
            Active patient
          </label>
        )}

        {message && <p className="text-sm text-teal-300">{message}</p>}

        <button
          type="submit"
          disabled={saving}
          className="rounded-lg bg-teal-500 px-4 py-2.5 text-sm font-medium text-slate-950 hover:bg-teal-400 disabled:opacity-60"
        >
          {saving ? 'Saving...' : isNew ? 'Create patient' : 'Save changes'}
        </button>
      </form>

      <style>{`
        .field-input {
          margin-top: 0.25rem;
          width: 100%;
          border-radius: 0.5rem;
          border: 1px solid rgb(51 65 85);
          background: rgb(2 6 23);
          padding: 0.5rem 0.75rem;
          outline: none;
        }
        .field-input:focus {
          border-color: rgb(20 184 166);
        }
        .field-input:disabled {
          opacity: 0.6;
        }
      `}</style>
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

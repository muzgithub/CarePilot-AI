import { useState } from 'react'
import { changePasswordRequest } from '../api/client'
import AppPageShell from '../components/AppPageShell'
import Icon from '../components/Icon'
import { useAuth } from '../context/AuthContext'
import { useLanguage } from '../context/LanguageContext'

const EMPTY = { current_password: '', new_password: '', confirm_password: '' }

const FIELDS = [
  { key: 'current_password', label: 'Current password', autoComplete: 'current-password' },
  { key: 'new_password', label: 'New password', autoComplete: 'new-password', hint: 'At least 8 characters.' },
  { key: 'confirm_password', label: 'Confirm new password', autoComplete: 'new-password' },
]

export default function ChangePasswordPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const [form, setForm] = useState(EMPTY)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setMessage('')
    const next = {}
    if (!form.current_password) next.current_password = 'Current password is required.'
    if (form.new_password.length < 8) next.new_password = 'New password must be at least 8 characters.'
    else if (form.new_password === form.current_password) {
      next.new_password = 'New password must be different from the current password.'
    }
    if (form.confirm_password !== form.new_password) next.confirm_password = 'Passwords do not match.'
    setErrors(next)
    if (Object.keys(next).length) return

    setSaving(true)
    try {
      const res = await changePasswordRequest(form.current_password, form.new_password)
      setForm(EMPTY)
      setShow(false)
      setMessage(res?.message || 'Password changed successfully')
    } catch (err) {
      const data = err?.response?.data
      if (data?.errors) setErrors(data.errors)
      else setError(data?.message || err.message || 'Could not change password')
    } finally {
      setSaving(false)
    }
  }

  return (
    <AppPageShell title={t('changePassword')} subtitle={`Update the password for ${user?.email || 'your account'}`}>
      <form onSubmit={handleSubmit} noValidate className="cp-card w-full max-w-md space-y-4 p-6">
        {FIELDS.map((f) => (
          <label key={f.key} className="block text-sm">
            <span className="font-medium">{f.label}</span>
            <input
              type={show ? 'text' : 'password'}
              className="field"
              autoComplete={f.autoComplete}
              value={form[f.key]}
              aria-invalid={Boolean(errors[f.key])}
              onChange={(e) => {
                setForm((prev) => ({ ...prev, [f.key]: e.target.value }))
                if (errors[f.key]) setErrors((prev) => ({ ...prev, [f.key]: undefined }))
              }}
            />
            {errors[f.key] ? (
              <span className="mt-1 block text-xs" style={{ color: 'var(--cp-danger)' }}>
                {errors[f.key]}
              </span>
            ) : f.hint ? (
              <span className="mt-1 block text-xs" style={{ color: 'var(--cp-muted)' }}>
                {f.hint}
              </span>
            ) : null}
          </label>
        ))}

        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={show} onChange={(e) => setShow(e.target.checked)} />
          Show passwords
        </label>

        {error ? (
          <p className="cp-alert cp-alert-error" role="alert">
            {error}
          </p>
        ) : null}
        {message ? (
          <p className="cp-alert cp-alert-success" role="status">
            {message}
          </p>
        ) : null}

        <button type="submit" className="cp-btn cp-btn-primary w-full" disabled={saving}>
          <Icon name="lock" size={16} />
          {saving ? 'Updating…' : 'Update password'}
        </button>
      </form>
    </AppPageShell>
  )
}

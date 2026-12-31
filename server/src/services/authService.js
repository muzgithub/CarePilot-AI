import crypto from 'crypto'
import { User } from '../models/User.js'
import { Patient } from '../models/Patient.js'
import { PasswordReset } from '../models/PasswordReset.js'
import { env, ROLES } from '../config/env.js'
import { signToken } from '../utils/jwt.js'
import { hasActiveDoctorProfile } from '../middleware/auth.js'
import { appUrl, mailStatus, sendMail, wrapEmailHtml } from './mailService.js'
import { deliverToUser, notifyAdmins } from './notificationService.js'

function runInBackground(label, work) {
  Promise.resolve()
    .then(work)
    .catch((err) => {
      console.error(`[${label}]`, err?.message || err)
    })
}

function validationError(errors) {
  const err = new Error('Validation failed')
  err.status = 422
  err.errors = errors
  return err
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

function makeToken() {
  return crypto.randomBytes(32).toString('hex')
}

export async function attemptLogin(email, password) {
  const user = await User.findOne({ email: email.toLowerCase().trim() }).select('+password_hash')
  if (!user || !user.is_active) {
    return { user: null, reason: 'invalid' }
  }
  const ok = await user.comparePassword(password)
  if (!ok) {
    return { user: null, reason: 'invalid' }
  }
  if (!(await hasActiveDoctorProfile(user))) {
    return { user: null, reason: 'inactive_doctor' }
  }
  if (!user.email_verified && user.role === 'patient') {
    return { user, reason: 'unverified' }
  }
  return { user, reason: null }
}

export async function createUser({ email, password, full_name, role, email_verified = false }) {
  const normalizedRole = String(role || 'patient').toLowerCase().trim()
  const normalizedEmail = String(email || '').toLowerCase().trim()
  const fullName = String(full_name || '').trim()

  const errors = {}
  if (!ROLES.includes(normalizedRole)) {
    errors.role = 'Invalid role.'
  }
  if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    errors.email = 'Valid email is required.'
  }
  if (!password || String(password).length < 8) {
    errors.password = 'Password must be at least 8 characters.'
  }
  if (!fullName || fullName.length < 2) {
    errors.full_name = 'Full name is required.'
  }
  if (Object.keys(errors).length) {
    throw validationError(errors)
  }

  const exists = await User.findOne({ email: normalizedEmail })
  if (exists) {
    throw validationError({ email: 'An account with this email already exists.' })
  }

  const password_hash = await User.hashPassword(password)
  const user = await User.create({
    email: normalizedEmail,
    password_hash,
    full_name: fullName,
    role: normalizedRole,
    is_active: true,
    email_verified: Boolean(email_verified),
    email_verified_at: email_verified ? new Date() : null,
  })

  return user
}

async function saveEmailVerificationToken(user) {
  const token = makeToken()
  user.email_verification_token_hash = hashToken(token)
  user.email_verification_expires = new Date(Date.now() + 24 * 60 * 60 * 1000)
  await user.save()
  return { token, verifyUrl: appUrl(`/verify-email?token=${token}`) }
}

async function sendVerificationEmail(user, verifyUrl) {
  return sendMail({
    to: user.email,
    subject: '[CarePilot] Verify your email',
    text: `Hi ${user.full_name},\n\nVerify your CarePilot account:\n${verifyUrl}\n\nThis link expires in 24 hours.`,
    html: wrapEmailHtml({
      title: 'Verify your email',
      greeting: `Hi ${user.full_name},`,
      bodyHtml:
        '<p>Thanks for joining CarePilot. Please verify your email to activate your patient account.</p>',
      ctaLabel: 'Verify email',
      ctaUrl: verifyUrl,
    }),
  })
}

async function issueEmailVerification(user) {
  const verification = await saveEmailVerificationToken(user)
  const mail = await sendVerificationEmail(user, verification.verifyUrl)
  return { ...verification, mail }
}

export async function registerPatient(input) {
  const fullName = String(input.full_name || '').trim()
  const email = String(input.email || '').toLowerCase().trim()
  const password = String(input.password || '')
  const phone = String(input.phone || '').trim()
  const dateOfBirth = String(input.date_of_birth || '').trim()
  const gender = String(input.gender || 'unspecified').toLowerCase().trim()

  const errors = {}
  if (!fullName || fullName.length < 2) errors.full_name = 'Full name is required.'
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = 'Valid email is required.'
  if (password.length < 8) errors.password = 'Password must be at least 8 characters.'
  if (phone && !/^[0-9+\-\s]{7,20}$/.test(phone)) errors.phone = 'Invalid phone format.'
  if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) {
    errors.date_of_birth = 'Use YYYY-MM-DD format.'
  }
  if (!['male', 'female', 'other', 'unspecified'].includes(gender)) {
    errors.gender = 'Invalid gender.'
  }
  if (Object.keys(errors).length) {
    throw validationError(errors)
  }

  const patientEmailExists = await Patient.findOne({ email })
  if (patientEmailExists) {
    throw validationError({ email: 'A patient with this email already exists.' })
  }

  const user = await createUser({
    email,
    password,
    full_name: fullName,
    role: 'patient',
    email_verified: false,
  })

  const patient_code = await Patient.nextPatientCode()
  const patient = await Patient.create({
    patient_code,
    user_id: user._id,
    full_name: fullName,
    email,
    phone: phone || null,
    date_of_birth: dateOfBirth ? new Date(dateOfBirth) : null,
    gender,
  })

  const verification = await saveEmailVerificationToken(user)

  try {
    await deliverToUser({
      user_id: user._id,
      channel: 'in_app',
      title: 'Verify your email',
      body: 'We sent a verification link to your inbox. Verify to sign in fully.',
      priority: 'urgent',
      also_email: false,
    })
  } catch {
    // never break registration
  }

  runInBackground('register-mail', async () => {
    await sendVerificationEmail(user, verification.verifyUrl)
    await notifyAdmins(
      'New patient registered',
      `${fullName} (${email}) created an account and needs email verification.`,
      'normal',
    )
  })

  const smtpConfigured = mailStatus().smtp_configured
  const result = {
    requires_verification: true,
    email: user.email,
    message: 'Check your email for a verification link before signing in.',
    mail_queued: true,
    mail_sent: false,
    mail_mocked: !smtpConfigured,
    user: user.toPublicJSON(),
    patient: {
      id: patient._id.toString(),
      patient_code: patient.patient_code,
      full_name: patient.full_name,
      email: patient.email,
    },
  }

  if (env.appDebug) {
    result.debug_verify_token = verification.token
    result.debug_verify_url = verification.verifyUrl
  }

  return result
}

export async function verifyEmailToken(token) {
  if (!token) return { ok: false, reason: 'missing' }
  const token_hash = hashToken(token)
  const user = await User.findOne({
    email_verification_token_hash: token_hash,
    email_verification_expires: { $gt: new Date() },
  }).select('+email_verification_token_hash +email_verification_expires')

  if (!user) return { ok: false, reason: 'invalid' }

  user.email_verified = true
  user.email_verified_at = new Date()
  user.email_verification_token_hash = null
  user.email_verification_expires = null
  await user.save()

  try {
    await deliverToUser({
      user_id: user._id,
      channel: 'in_app',
      title: 'Email verified',
      body: 'Your CarePilot account is verified. You can sign in and book care.',
      priority: 'normal',
      also_email: false,
    })
  } catch {
    // ignore
  }

  runInBackground('verify-mail', () =>
    deliverToUser({
      user_id: user._id,
      channel: 'email',
      title: 'Email verified',
      body: 'Your CarePilot account is verified. You can sign in and book care.',
      priority: 'normal',
    }),
  )

  return { ok: true, user: user.toPublicJSON() }
}

export async function resendVerification(email) {
  const user = await User.findOne({
    email: String(email || '').toLowerCase().trim(),
    role: 'patient',
    is_active: true,
  }).select('+email_verification_token_hash +email_verification_expires')

  if (!user) {
    return { sent: false, message: 'If that email exists, a verification link was sent.' }
  }
  if (user.email_verified) {
    return { sent: false, already_verified: true, message: 'Email is already verified. Please sign in.' }
  }

  const verification = await saveEmailVerificationToken(user)
  runInBackground('resend-verify-mail', () => sendVerificationEmail(user, verification.verifyUrl))
  const result = {
    sent: true,
    message: 'Verification email sent.',
    mail_queued: true,
    mail_mocked: !mailStatus().smtp_configured,
  }
  if (env.appDebug) {
    result.debug_verify_token = verification.token
    result.debug_verify_url = verification.verifyUrl
  }
  return result
}

export async function createPasswordReset(email) {
  const user = await User.findOne({
    email: email.toLowerCase().trim(),
    is_active: true,
  })
  if (!user) {
    return null
  }

  const token = makeToken()
  const token_hash = hashToken(token)
  const expires_at = new Date(Date.now() + 60 * 60 * 1000)

  await PasswordReset.create({
    user_id: user._id,
    token_hash,
    expires_at,
  })

  const resetUrl = appUrl(`/reset-password?token=${token}`)
  const mail = await sendMail({
    to: user.email,
    subject: '[CarePilot] Reset your password',
    text: `Hi ${user.full_name},\n\nReset your password:\n${resetUrl}\n\nThis link expires in 1 hour. If you did not request this, ignore the email.`,
    html: wrapEmailHtml({
      title: 'Reset your password',
      greeting: `Hi ${user.full_name},`,
      bodyHtml:
        '<p>We received a request to reset your CarePilot password. Click below to choose a new password.</p><p>If you did not request this, you can ignore this email.</p>',
      ctaLabel: 'Reset password',
      ctaUrl: resetUrl,
      footerNote: 'Link expires in 1 hour.',
    }),
  })

  try {
    await deliverToUser({
      user_id: user._id,
      channel: 'in_app',
      title: 'Password reset requested',
      body: 'A password reset link was emailed to you. It expires in 1 hour.',
      priority: 'urgent',
      also_email: false,
    })
  } catch {
    // ignore
  }

  return {
    email: user.email,
    full_name: user.full_name,
    token,
    expires_at: expires_at.toISOString(),
    resetUrl,
    mail,
  }
}

export async function resetPassword(token, password) {
  if (!token || String(password).length < 8) {
    return false
  }

  const token_hash = hashToken(token)
  const row = await PasswordReset.findOne({
    token_hash,
    used_at: null,
    expires_at: { $gt: new Date() },
  })

  if (!row) {
    return false
  }

  const password_hash = await User.hashPassword(password)
  await User.findByIdAndUpdate(row.user_id, { password_hash })
  row.used_at = new Date()
  await row.save()

  try {
    await deliverToUser({
      user_id: row.user_id,
      channel: 'in_app',
      title: 'Password updated',
      body: 'Your CarePilot password was changed successfully.',
      priority: 'normal',
      also_email: true,
    })
  } catch {
    // ignore
  }

  return true
}

const CHANGE_PASSWORD_WINDOW_MS = 15 * 60 * 1000
const CHANGE_PASSWORD_MAX_FAILS = 5
const changePasswordFails = new Map()

export async function changePassword(userId, currentPassword, newPassword) {
  const key = String(userId)
  const fails = changePasswordFails.get(key)
  if (fails && Date.now() - fails.start >= CHANGE_PASSWORD_WINDOW_MS) changePasswordFails.delete(key)
  if ((changePasswordFails.get(key)?.count || 0) >= CHANGE_PASSWORD_MAX_FAILS) {
    const err = new Error('Too many incorrect attempts. Please try again in 15 minutes.')
    err.status = 429
    throw err
  }

  const current = String(currentPassword || '')
  const next = String(newPassword || '')
  const errors = {}
  if (!current) errors.current_password = 'Current password is required.'
  if (next.length < 8) errors.new_password = 'New password must be at least 8 characters.'
  else if (next === current) errors.new_password = 'New password must be different from the current password.'
  if (Object.keys(errors).length) throw validationError(errors)

  const user = await User.findById(userId).select('+password_hash')
  if (!user || !(await user.comparePassword(current))) {
    const hit = changePasswordFails.get(key) || { start: Date.now(), count: 0 }
    hit.count += 1
    changePasswordFails.set(key, hit)
    throw validationError({ current_password: 'Current password is incorrect.' })
  }
  changePasswordFails.delete(key)

  user.password_hash = await User.hashPassword(next)
  await user.save()
  await PasswordReset.updateMany({ user_id: user._id, used_at: null }, { used_at: new Date() })

  try {
    await deliverToUser({
      user_id: user._id,
      channel: 'in_app',
      title: 'Password updated',
      body: 'Your CarePilot password was changed successfully.',
      priority: 'normal',
      also_email: true,
    })
  } catch {
    // ignore
  }
}

export function issueAuthPayload(user) {
  return {
    token: signToken(user),
    token_type: 'Bearer',
    user: user.toPublicJSON(),
  }
}

import { Router } from 'express'
import { env } from '../config/env.js'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  attemptLogin,
  changePassword,
  createPasswordReset,
  issueAuthPayload,
  registerPatient,
  resendVerification,
  resetPassword,
  verifyEmailToken,
} from '../services/authService.js'
import { mailStatus } from '../services/mailService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.post('/login', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim()
    const password = String(req.body?.password || '')

    if (!email || !password) {
      return error(res, 'Email and password are required', 422)
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return error(res, 'Invalid email address', 422)
    }

    const { user, reason } = await attemptLogin(email, password)
    if (reason === 'unverified') {
      return error(res, 'Please verify your email before signing in.', 403, {
        email_unverified: true,
        email: user.email,
      })
    }
    if (reason === 'inactive_doctor') {
      return error(res, 'This doctor account is inactive. Please contact the hospital admin.', 403)
    }
    if (!user) {
      return error(res, 'Invalid email or password', 401)
    }

    return success(res, issueAuthPayload(user), 'Login successful')
  } catch (err) {
    return next(err)
  }
})

router.post('/register', async (req, res, next) => {
  try {
    const result = await registerPatient(req.body || {})
    return success(res, result, 'Registration successful — verify your email', 201)
  } catch (err) {
    if (err.status === 422) {
      return error(res, err.message || 'Validation failed', 422, err.errors)
    }
    return next(err)
  }
})

router.post('/verify-email', async (req, res, next) => {
  try {
    const token = String(req.body?.token || req.query?.token || '').trim()
    const result = await verifyEmailToken(token)
    if (!result.ok) {
      return error(res, 'Invalid or expired verification link', 400)
    }
    return success(res, { user: result.user }, 'Email verified successfully')
  } catch (err) {
    return next(err)
  }
})

router.get('/verify-email', async (req, res, next) => {
  try {
    const token = String(req.query?.token || '').trim()
    const result = await verifyEmailToken(token)
    if (!result.ok) {
      return error(res, 'Invalid or expired verification link', 400)
    }
    return success(res, { user: result.user }, 'Email verified successfully')
  } catch (err) {
    return next(err)
  }
})

router.post('/resend-verification', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return error(res, 'A valid email is required', 422)
    }
    const result = await resendVerification(email)
    return success(res, result, result.message || 'Verification email requested')
  } catch (err) {
    return next(err)
  }
})

router.post('/logout', authenticate, (_req, res) => {
  return success(res, null, 'Logged out successfully')
})

router.get('/me', authenticate, (req, res) => {
  return success(res, { user: req.user.toPublicJSON(), mail: mailStatus() })
})

router.post('/change-password', authenticate, requireRoles('doctor', 'patient'), async (req, res, next) => {
  try {
    await changePassword(req.user._id, req.body?.current_password, req.body?.new_password)
    return success(res, null, 'Password changed successfully')
  } catch (err) {
    if (err.status === 422) return error(res, Object.values(err.errors)[0] || err.message, 422, err.errors)
    if (err.status === 429) return error(res, err.message, 429)
    return next(err)
  }
})

router.post('/forgot-password', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim()
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return error(res, 'A valid email is required', 422)
    }

    const reset = await createPasswordReset(email)

    const payload = {
      message: 'If that email exists, a reset link has been sent.',
      email_sent: Boolean(reset?.mail?.sent || reset?.mail?.mocked),
      mail_mocked: Boolean(reset?.mail?.mocked),
    }

    if (reset && env.appDebug) {
      payload.debug_reset_token = reset.token
      payload.debug_expires_at = reset.expires_at
      payload.debug_reset_url = reset.resetUrl
    }

    return success(res, payload, 'Password reset requested')
  } catch (err) {
    return next(err)
  }
})

router.post('/reset-password', async (req, res, next) => {
  try {
    const token = String(req.body?.token || '').trim()
    const password = String(req.body?.password || '')

    if (!token || password.length < 8) {
      return error(res, 'Token and a password of at least 8 characters are required', 422)
    }

    const ok = await resetPassword(token, password)
    if (!ok) {
      return error(res, 'Invalid or expired reset token', 400)
    }

    return success(res, null, 'Password updated successfully')
  } catch (err) {
    return next(err)
  }
})

export default router

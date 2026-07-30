import { Router } from 'express'
import { env } from '../config/env.js'
import { authenticate } from '../middleware/auth.js'
import {
  attemptLogin,
  createPasswordReset,
  issueAuthPayload,
  registerPatient,
  resetPassword,
} from '../services/authService.js'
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

    const user = await attemptLogin(email, password)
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
    return success(res, result, 'Registration successful', 201)
  } catch (err) {
    if (err.status === 422) {
      return error(res, err.message || 'Validation failed', 422, err.errors)
    }
    return next(err)
  }
})

router.post('/logout', authenticate, (_req, res) => {
  // Stateless JWT: client discards token. Endpoint kept for API symmetry.
  return success(res, null, 'Logged out successfully')
})

router.get('/me', authenticate, (req, res) => {
  return success(res, { user: req.user.toPublicJSON() })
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
      mock_email: true,
    }

    if (reset && env.appDebug) {
      payload.debug_reset_token = reset.token
      payload.debug_expires_at = reset.expires_at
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

import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { aiSmokeTest, integrationStatus } from '../services/integrationService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.get('/status', authenticate, async (req, res, next) => {
  try {
    return success(res, await integrationStatus(req.user))
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/ai-smoke', authenticate, async (req, res, next) => {
  try {
    if (!['admin', 'navigator'].includes(req.user.role)) {
      return error(res, 'Forbidden', 403)
    }
    return success(res, await aiSmokeTest(), 'AI smoke test complete')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

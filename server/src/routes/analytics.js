import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import { analyticsReport } from '../services/analyticsService.js'
import { error, success } from '../utils/response.js'

const router = Router()
router.use(authenticate)
router.use(requireRoles('admin', 'navigator', 'doctor', 'patient'))

router.get(['/', '/report'], async (req, res, next) => {
  try {
    return success(res, await analyticsReport(req.user, req.query.days))
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { markAllRead } from '../services/notificationService.js'
import { dashboardSummary } from '../services/dashboardService.js'
import { error, success } from '../utils/response.js'

const router = Router()
router.use(authenticate)

router.get('/', async (req, res, next) => {
  try {
    return success(res, await dashboardSummary(req.user), 'Dashboard loaded')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/notifications/read-all', async (req, res, next) => {
  try {
    const data = await markAllRead(req.user)
    return success(res, data, 'Notifications marked as read')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

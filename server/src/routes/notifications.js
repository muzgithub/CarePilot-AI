import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  findNotification,
  listNotifications,
  markAllRead,
  markRead,
  sendNotification,
  sendReminder,
  unreadCount,
} from '../services/notificationService.js'
import { mailStatus } from '../services/mailService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)

router.get('/', async (req, res, next) => {
  try {
    const data = await listNotifications(req.user, req.query)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/unread-count', async (req, res, next) => {
  try {
    const data = await unreadCount(req.user)
    return success(res, { ...data, mail: mailStatus() })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post(
  '/send',
  requireRoles('admin', 'navigator', 'doctor', 'patient', 'medical'),
  async (req, res, next) => {
    try {
      const result = await sendNotification(req.body || {}, req.user)
      return success(res, result, 'Notification sent', 201)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post('/remind', requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    const result = await sendReminder(req.body || {}, req.user)
    return success(res, result, 'Reminder sent (in-app + email)', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/read-all', async (req, res, next) => {
  try {
    const data = await markAllRead(req.user)
    return success(res, data, 'Notifications marked as read')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/:id/read', async (req, res, next) => {
  try {
    const notification = await markRead(req.params.id, req.user)
    return success(res, { notification }, 'Notification marked as read')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const notification = await findNotification(req.params.id, req.user)
    if (!notification) return error(res, 'Notification not found', 404)
    return success(res, { notification })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

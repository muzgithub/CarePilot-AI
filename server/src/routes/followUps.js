import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  cancelFollowUp,
  completeFollowUp,
  createFollowUp,
  findFollowUp,
  generateFromAppointment,
  generateFromPrescription,
  listFollowUps,
  upcomingFollowUps,
} from '../services/followUpService.js'
import { error, success } from '../utils/response.js'

const router = Router()
router.use(authenticate)

router.get('/', async (req, res, next) => {
  try {
    return success(res, await listFollowUps(req.user, req.query))
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/upcoming', async (req, res, next) => {
  try {
    return success(res, await upcomingFollowUps(req.user, req.query.hours))
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/', requireRoles('admin', 'navigator', 'doctor', 'patient'), async (req, res, next) => {
  try {
    const reminder = await createFollowUp(req.body || {}, req.user)
    return success(res, { reminder }, 'Reminder created', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post(
  '/from-prescription/:id',
  requireRoles('admin', 'navigator', 'doctor'),
  async (req, res, next) => {
    try {
      const result = await generateFromPrescription(req.params.id, req.user)
      return success(res, result, 'Medicine reminders generated', 201)
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/from-appointment/:id',
  requireRoles('admin', 'navigator', 'doctor', 'patient'),
  async (req, res, next) => {
    try {
      const result = await generateFromAppointment(req.params.id, req.user)
      return success(res, result, 'Appointment reminder generated', 201)
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post('/:id/complete', async (req, res, next) => {
  try {
    const reminder = await completeFollowUp(req.params.id, req.user)
    return success(res, { reminder }, 'Reminder completed')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post(
  '/:id/cancel',
  requireRoles('admin', 'navigator', 'doctor', 'patient'),
  async (req, res, next) => {
    try {
      const reminder = await cancelFollowUp(req.params.id, req.user)
      return success(res, { reminder }, 'Reminder cancelled')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.get('/:id', async (req, res, next) => {
  try {
    const reminder = await findFollowUp(req.params.id, req.user)
    if (!reminder) return error(res, 'Reminder not found', 404)
    return success(res, { reminder })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

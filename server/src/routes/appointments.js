import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  bookAppointment,
  cancelAppointment,
  completeAppointment,
  findAppointment,
  getSlots,
  listAppointments,
  markNoShow,
  rescheduleAppointment,
  rewriteAppointmentDiscussion,
  saveVisitNotes,
} from '../services/appointmentService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)

router.get('/slots', async (req, res, next) => {
  try {
    const data = await getSlots(req.user, req.query.doctor_id, req.query.date)
    return success(res, data)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/', async (req, res, next) => {
  try {
    const data = await listAppointments(req.user, req.query)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/', async (req, res, next) => {
  try {
    const appointment = await bookAppointment(req.body || {}, req.user)
    return success(res, { appointment }, 'Appointment booked', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const appointment = await findAppointment(req.params.id, req.user)
    if (!appointment) return error(res, 'Appointment not found', 404)
    return success(res, { appointment })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/:id/cancel', async (req, res, next) => {
  try {
    const appointment = await cancelAppointment(req.params.id, req.user)
    return success(res, { appointment }, 'Appointment cancelled')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/:id/reschedule', async (req, res, next) => {
  try {
    const appointment = await rescheduleAppointment(req.params.id, req.user, req.body || {})
    return success(res, { appointment }, 'Appointment rescheduled')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/:id/complete', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const appointment = await completeAppointment(req.params.id, req.user, req.body || {})
    return success(res, { appointment }, 'Visit completed')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/:id/no-show', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const appointment = await markNoShow(req.params.id, req.user)
    return success(res, { appointment }, 'Marked as no-show')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post(
  '/:id/visit-notes',
  requireRoles('admin', 'navigator', 'doctor'),
  async (req, res, next) => {
    try {
      const appointment = await saveVisitNotes(req.params.id, req.user, req.body || {})
      return success(res, { appointment }, 'Visit notes saved')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status)
      return next(err)
    }
  },
)

router.post(
  '/:id/rewrite-discussion',
  requireRoles('admin', 'navigator', 'doctor'),
  async (req, res, next) => {
    try {
      const data = await rewriteAppointmentDiscussion(req.params.id, req.user, req.body || {})
      return success(res, data, 'Discussion rewritten')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status)
      return next(err)
    }
  },
)

export default router

import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  getReferralSlots,
  listReferralsForPatient,
  listSuggestableDoctors,
  suggestAndBookDoctor,
} from '../services/referralService.js'
import { error, success } from '../utils/response.js'

const router = Router()
router.use(authenticate)

router.get(
  '/suggestable-doctors',
  requireRoles('doctor', 'admin', 'navigator'),
  async (req, res, next) => {
    try {
      const patientId = String(req.query.patient_id || '').trim()
      return success(res, await listSuggestableDoctors(req.user, patientId))
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.get('/patient/:patientId', requireRoles('doctor', 'admin', 'navigator', 'patient'), async (req, res, next) => {
  try {
    return success(res, await listReferralsForPatient(req.user, req.params.patientId))
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/slots', requireRoles('doctor', 'admin', 'navigator'), async (req, res, next) => {
  try {
    const data = await getReferralSlots(
      req.user,
      String(req.query.doctor_id || '').trim(),
      String(req.query.date || '').trim(),
    )
    return success(res, data)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/', requireRoles('doctor', 'admin', 'navigator'), async (req, res, next) => {
  try {
    const data = await suggestAndBookDoctor(req.user, req.body || {})
    return success(res, data, 'Doctor suggested', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

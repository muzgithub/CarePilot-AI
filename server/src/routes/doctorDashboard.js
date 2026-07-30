import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  doctorDashboardOverview,
  patientWorkspace,
  regenerateBriefing,
} from '../services/doctorDashboardService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)
router.use(requireRoles('admin', 'navigator', 'doctor'))

router.get('/', async (req, res, next) => {
  try {
    const data = await doctorDashboardOverview(req.user, { doctorId: req.query.doctor_id })
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/patient-workspace', async (req, res, next) => {
  try {
    const data = await patientWorkspace(req.user, {
      patientId: req.query.patient_id,
      doctorId: req.query.doctor_id,
    })
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/patient-workspace/briefing', async (req, res, next) => {
  try {
    const patientId = req.body?.patient_id || req.query.patient_id
    const doctorId = req.body?.doctor_id || req.query.doctor_id
    const data = await regenerateBriefing(req.user, { patientId, doctorId })
    return success(res, data, 'Briefing regenerated')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

export default router

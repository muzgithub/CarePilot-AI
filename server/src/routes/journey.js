import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import { Patient } from '../models/Patient.js'
import { journeyForPatient, careProgressForPatient, careReportForPatient } from '../services/journeyService.js'
import { nextStepForUser } from '../services/nextStepService.js'
import { error, success } from '../utils/response.js'

const router = Router()
router.use(authenticate)

router.get('/next-step', async (req, res, next) => {
  try {
    const patientId = String(req.query.patient_id || '').trim() || undefined
    const pathname = String(req.query.pathname || '').trim() || undefined
    return success(res, await nextStepForUser(req.user, { patientId, pathname }), 'Next step ready')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/progress', async (req, res, next) => {
  try {
    let patientId = String(req.query.patient_id || '').trim()
    if (req.user.role === 'patient') {
      const mine = await Patient.findOne({ user_id: req.user._id })
      if (!mine) return error(res, 'No patient profile linked to this login', 404)
      patientId = mine._id.toString()
    } else if (!patientId) {
      return error(res, 'Validation failed', 422, { patient_id: 'Patient is required.' })
    }
    const journey = await journeyForPatient(patientId, req.user)
    return success(res, {
      patient: journey.patient,
      care_progress: journey.care_progress || (await careProgressForPatient(patientId)),
    })
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/care-report', async (req, res, next) => {
  try {
    let patientId = String(req.query.patient_id || '').trim()
    if (req.user.role === 'patient') {
      const mine = await Patient.findOne({ user_id: req.user._id })
      if (!mine) return error(res, 'No patient profile linked to this login', 404)
      patientId = mine._id.toString()
    } else if (!patientId) {
      return error(res, 'Validation failed', 422, { patient_id: 'Patient is required.' })
    }
    if (!['patient', 'doctor', 'admin', 'navigator'].includes(req.user.role)) {
      return error(res, 'Forbidden', 403)
    }
    return success(res, await careReportForPatient(patientId, req.user), 'Care report ready')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/', async (req, res, next) => {
  try {
    let patientId = String(req.query.patient_id || '').trim()
    if (req.user.role === 'patient') {
      const mine = await Patient.findOne({ user_id: req.user._id })
      if (!mine) return error(res, 'No patient profile linked to this login', 404)
      patientId = mine._id.toString()
    } else if (!patientId) {
      return error(res, 'Validation failed', 422, { patient_id: 'Patient is required.' })
    }
    return success(res, await journeyForPatient(patientId, req.user))
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/patients/:id', async (req, res, next) => {
  try {
    return success(res, await journeyForPatient(req.params.id, req.user))
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

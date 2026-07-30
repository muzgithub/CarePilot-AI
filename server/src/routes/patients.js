import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  createPatient,
  deletePatient,
  findPatient,
  listPatients,
  updatePatient,
} from '../services/patientService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)

router.get('/', async (req, res, next) => {
  try {
    const data = await listPatients(req.user, {
      search: req.query.search,
      page: req.query.page,
      perPage: req.query.per_page,
    })
    return success(res, data)
  } catch (err) {
    return next(err)
  }
})

router.post('/', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const patient = await createPatient(req.body || {}, req.user)
    return success(res, { patient }, 'Patient created', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const patient = await findPatient(req.params.id, req.user)
    if (!patient) return error(res, 'Patient not found', 404)
    return success(res, { patient })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.put('/:id', async (req, res, next) => {
  try {
    const patient = await updatePatient(req.params.id, req.body || {}, req.user)
    return success(res, { patient }, 'Patient updated')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.patch('/:id', async (req, res, next) => {
  try {
    const patient = await updatePatient(req.params.id, req.body || {}, req.user)
    return success(res, { patient }, 'Patient updated')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.delete('/:id', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    await deletePatient(req.params.id, req.user)
    return success(res, null, 'Patient deleted')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

export default router

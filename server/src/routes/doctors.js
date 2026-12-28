import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  createDoctor,
  deleteDoctor,
  findDoctor,
  listDoctors,
  removeDoctorPhoto,
  saveDoctorPhoto,
  updateDoctor,
  updateWorkingHours,
} from '../services/doctorService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)

router.get('/', async (req, res, next) => {
  try {
    const data = await listDoctors(req.user, {
      search: req.query.search,
      page: req.query.page,
      perPage: req.query.per_page,
    })
    return success(res, data)
  } catch (err) {
    return next(err)
  }
})

router.post('/', requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    const doctor = await createDoctor(req.body || {}, req.user)
    return success(res, { doctor }, 'Doctor created', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/:id/working-hours', async (req, res, next) => {
  try {
    const doctor = await findDoctor(req.params.id, req.user, { withHours: true })
    if (!doctor) return error(res, 'Doctor not found', 404)
    return success(res, { working_hours: doctor.working_hours })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.put('/:id/working-hours', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const hours = req.body?.working_hours ?? req.body
    const doctor = await updateWorkingHours(req.params.id, hours, req.user)
    return success(res, { doctor }, 'Working hours updated')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.patch('/:id/working-hours', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const hours = req.body?.working_hours ?? req.body
    const doctor = await updateWorkingHours(req.params.id, hours, req.user)
    return success(res, { doctor }, 'Working hours updated')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.put('/:id/photo', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const doctor = await saveDoctorPhoto(req.params.id, req.body?.photo, req.user)
    return success(res, { doctor }, 'Doctor photo updated')
  } catch (err) {
    if (err.status === 422) return error(res, err.errors?.photo || err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.delete('/:id/photo', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const doctor = await removeDoctorPhoto(req.params.id, req.user)
    return success(res, { doctor }, 'Doctor photo removed')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const doctor = await findDoctor(req.params.id, req.user)
    if (!doctor) return error(res, 'Doctor not found', 404)
    return success(res, { doctor })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.put('/:id', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const doctor = await updateDoctor(req.params.id, req.body || {}, req.user)
    return success(res, { doctor }, 'Doctor updated')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.patch('/:id', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const doctor = await updateDoctor(req.params.id, req.body || {}, req.user)
    return success(res, { doctor }, 'Doctor updated')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.delete('/:id', requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    await deleteDoctor(req.params.id, req.user)
    return success(res, null, 'Doctor deleted')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

export default router

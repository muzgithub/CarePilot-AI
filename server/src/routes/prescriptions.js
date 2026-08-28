import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  cancelPrescription,
  createPrescription,
  explainPrescription,
  findPrescription,
  issuePrescription,
  listPrescriptions,
  updatePrescription,
  uploadScannedPrescription,
} from '../services/prescriptionService.js'
import { error, success } from '../utils/response.js'
import multer from 'multer'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
})

const router = Router()

router.use(authenticate)

router.get('/', async (req, res, next) => {
  try {
    const data = await listPrescriptions(req.user, req.query)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/upload-scan', requireRoles('admin', 'navigator', 'doctor'), upload.single('file'), async (req, res, next) => {
  try {
    const prescription = await uploadScannedPrescription(req.user, req.body || {}, req.file)
    return success(res, { prescription }, 'Scanned prescription uploaded and extracted', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const prescription = await createPrescription(req.body || {}, req.user)
    return success(res, { prescription }, 'Prescription created', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const prescription = await findPrescription(req.params.id, req.user)
    if (!prescription) return error(res, 'Prescription not found', 404)
    return success(res, { prescription })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.put('/:id', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const prescription = await updatePrescription(req.params.id, req.body || {}, req.user)
    return success(res, { prescription }, 'Prescription updated')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/:id/issue', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const prescription = await issuePrescription(req.params.id, req.user)
    return success(res, { prescription }, 'Prescription issued')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/:id/cancel', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const prescription = await cancelPrescription(req.params.id, req.user)
    return success(res, { prescription }, 'Prescription cancelled')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/:id/explain', async (req, res, next) => {
  try {
    const prescription = await explainPrescription(req.params.id, req.user)
    return success(res, { prescription }, 'Prescription explanation generated')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

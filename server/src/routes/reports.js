import { Router } from 'express'
import multer from 'multer'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  findReport,
  listReports,
  resummarizeReport,
  uploadReport,
} from '../services/reportService.js'
import { error, success } from '../utils/response.js'

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
})

const router = Router()
router.use(authenticate)

router.get('/', async (req, res, next) => {
  try {
    return success(res, await listReports(req.user, req.query))
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post(
  '/',
  requireRoles('admin', 'navigator', 'doctor', 'patient'),
  upload.single('file'),
  async (req, res, next) => {
    try {
      const report = await uploadReport(req.user, req.body || {}, req.file)
      return success(res, { report }, 'Report uploaded', 201)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.get('/:id', async (req, res, next) => {
  try {
    const report = await findReport(req.params.id, req.user)
    if (!report) return error(res, 'Report not found', 404)
    return success(res, { report })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/:id/summarize', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const report = await resummarizeReport(req.params.id, req.user)
    return success(res, { report }, 'Report re-summarized')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

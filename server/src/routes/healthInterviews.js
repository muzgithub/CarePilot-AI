import { Router } from 'express'
import multer from 'multer'
import { authenticate } from '../middleware/auth.js'
import {
  createHealthInterview,
  findHealthInterview,
  listHealthInterviews,
  ocrPrefillInterviewDocument,
} from '../services/healthInterviewService.js'
import {
  analyzeLifestyle,
  findLifestyleByInterview,
} from '../services/lifestyleAnalysisService.js'
import {
  findRecommendationByInterview,
  recommendSpecialist,
} from '../services/specialistRecommendationService.js'
import {
  bookSuggestedDoctor,
  suggestDoctorsWithAvailability,
} from '../services/interviewSuggestBookService.js'
import { error, success } from '../utils/response.js'

const router = Router()
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
})

router.use(authenticate)

router.get('/', async (req, res, next) => {
  try {
    const data = await listHealthInterviews(req.user, {
      patientId: req.query.patient_id || null,
      page: req.query.page,
      perPage: req.query.per_page,
    })
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/ocr-prefill', upload.single('file'), async (req, res, next) => {
  try {
    const data = await ocrPrefillInterviewDocument(req.user, req.file, {
      doc_type: String(req.body?.doc_type || 'general').trim() || 'general',
    })
    return success(res, data, 'OCR prefill ready')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/', upload.array('attachments', 5), async (req, res, next) => {
  try {
    let body = req.body || {}
    if (typeof body.payload === 'string') {
      try {
        body = { ...body, ...JSON.parse(body.payload) }
      } catch {
        /* use raw body fields */
      }
    }
    const docTypes = []
    const rawTypes = body.doc_types || body.doc_type
    if (Array.isArray(rawTypes)) docTypes.push(...rawTypes)
    else if (rawTypes) docTypes.push(String(rawTypes))
    while (docTypes.length < (req.files?.length || 0)) docTypes.push('general')

    const interview = await createHealthInterview(body, req.user, {
      files: req.files || [],
      doc_types: docTypes,
    })
    return success(res, { interview }, 'Health interview submitted', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/legacy', async (req, res, next) => {
  try {
    const interview = await createHealthInterview(req.body || {}, req.user)
    return success(res, { interview }, 'Health interview submitted', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/:id/lifestyle-analysis', async (req, res, next) => {
  try {
    const analysis = await findLifestyleByInterview(req.params.id, req.user)
    if (!analysis) return error(res, 'Lifestyle analysis not found for this interview', 404)
    return success(res, { analysis })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/:id/lifestyle-analysis', async (req, res, next) => {
  try {
    const analysis = await analyzeLifestyle(req.params.id, req.user)
    return success(res, { analysis }, 'Lifestyle analysis completed', 201)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/:id/specialist-recommendation', async (req, res, next) => {
  try {
    const recommendation = await findRecommendationByInterview(req.params.id, req.user)
    if (!recommendation) {
      return error(res, 'Specialist recommendation not found for this interview', 404)
    }
    return success(res, { recommendation })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.post('/:id/specialist-recommendation', async (req, res, next) => {
  try {
    const recommendation = await recommendSpecialist(req.params.id, req.user)
    return success(res, { recommendation }, 'Specialist recommendation generated', 201)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/:id/suggest-doctors', async (req, res, next) => {
  try {
    const data = await suggestDoctorsWithAvailability(req.params.id, req.user, req.query || {})
    return success(res, data, 'Suggested doctors ready')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/:id/book-suggestion', async (req, res, next) => {
  try {
    const data = await bookSuggestedDoctor(req.params.id, req.user, req.body || {})
    return success(res, data, 'Visit booked from suggestions', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/:id', async (req, res, next) => {
  try {
    const interview = await findHealthInterview(req.params.id, req.user)
    if (!interview) return error(res, 'Health interview not found', 404)
    return success(res, { interview })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

export default router

import { Router } from 'express'
import { authenticate } from '../middleware/auth.js'
import {
  createHealthInterview,
  findHealthInterview,
  listHealthInterviews,
} from '../services/healthInterviewService.js'
import {
  analyzeLifestyle,
  findLifestyleByInterview,
} from '../services/lifestyleAnalysisService.js'
import {
  findRecommendationByInterview,
  recommendSpecialist,
} from '../services/specialistRecommendationService.js'
import { error, success } from '../utils/response.js'

const router = Router()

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

router.post('/', async (req, res, next) => {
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

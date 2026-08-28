import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import { runCareNavigationAgent } from '../services/careNavigationAgentService.js'
import { goldenCases, runRoutingEval } from '../services/routingEvalService.js'
import {
  assignDoctor,
  findActiveAssignmentForPatient,
  findMyActiveAssignment,
  suggestionsForInterview,
} from '../services/assignmentService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)

router.post(
  '/care-agent/interviews/:id/run',
  requireRoles('admin', 'navigator', 'doctor', 'patient'),
  async (req, res, next) => {
    try {
      const data = await runCareNavigationAgent(req.params.id, req.user, req.body || {})
      return success(res, data, 'Care Navigation Agent finished')
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status)
      return next(err)
    }
  },
)

router.post('/routing-eval', requireRoles('admin', 'navigator', 'doctor'), async (req, res, next) => {
  try {
    const data = await runRoutingEval(req.user, req.body || {})
    return success(res, data, 'Routing evaluation complete')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/routing-eval/cases', requireRoles('admin', 'navigator', 'doctor'), (_req, res) => {
  const cases = goldenCases()
  return success(res, { cases, count: cases.length })
})

export default router

export const assignmentRouter = Router()
assignmentRouter.use(authenticate)

assignmentRouter.get('/mine', requireRoles('patient'), async (req, res, next) => {
  try {
    const assignment = await findMyActiveAssignment(req.user)
    return success(res, { assignment })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

assignmentRouter.get('/active', async (req, res, next) => {
  try {
    const assignment = await findActiveAssignmentForPatient(req.query.patient_id, req.user)
    return success(res, { assignment })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

assignmentRouter.get('/suggestions/:interviewId', requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    const data = await suggestionsForInterview(req.params.interviewId, req.user)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

assignmentRouter.post('/', requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    const assignment = await assignDoctor(req.body || {}, req.user)
    return success(res, { assignment }, 'Doctor assigned', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

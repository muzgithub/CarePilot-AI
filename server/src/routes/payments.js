import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  findPayment,
  listPayable,
  listPayments,
  simulatePayment,
} from '../services/paymentService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)

router.get('/', async (req, res, next) => {
  try {
    const data = await listPayments(req.user, req.query)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/payable', async (req, res, next) => {
  try {
    const data = await listPayable(req.user)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post(
  '/simulate',
  requireRoles('admin', 'navigator', 'doctor', 'patient'),
  async (req, res, next) => {
    try {
      const payment = await simulatePayment(req.body || {}, req.user)
      const message = payment?.status === 'paid' ? 'Payment successful' : 'Payment failed'
      const code = payment?.status === 'paid' ? 201 : 200
      return success(res, { payment }, message, code)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.get('/:id', async (req, res, next) => {
  try {
    const payment = await findPayment(req.params.id, req.user)
    if (!payment) return error(res, 'Payment not found', 404)
    return success(res, { payment })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

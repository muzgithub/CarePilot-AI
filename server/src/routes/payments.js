import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  collectManualPayment,
  createPaymentGatewayOrder,
  findPayment,
  listPayable,
  listPayments,
  paymentGatewayConfig,
  simulateBatchPayment,
  simulatePayment,
  verifyPaymentGateway,
} from '../services/paymentService.js'
import { sendPaymentReminder } from '../services/notificationService.js'
import { createPayLinkForPayment } from '../services/paymentPayLinkService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)

router.get('/gateway/config', (req, res) => {
  return success(res, paymentGatewayConfig(), 'Gateway config')
})

router.post(
  '/gateway/order',
  requireRoles('admin', 'navigator', 'doctor', 'patient'),
  async (req, res, next) => {
    try {
      const data = await createPaymentGatewayOrder(req.body || {}, req.user)
      return success(res, data, 'Payment order created', 201)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/gateway/verify',
  requireRoles('admin', 'navigator', 'doctor', 'patient'),
  async (req, res, next) => {
    try {
      const data = await verifyPaymentGateway(req.body || {}, req.user)
      return success(res, data, 'Payment verified', 201)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/manual-collect',
  requireRoles('admin', 'navigator', 'doctor', 'medical'),
  async (req, res, next) => {
    try {
      const data = await collectManualPayment(req.body || {}, req.user)
      return success(res, data, 'Payment recorded manually', 201)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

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

router.post(
  '/simulate-batch',
  requireRoles('admin', 'navigator', 'doctor', 'patient'),
  async (req, res, next) => {
    try {
      const data = await simulateBatchPayment(req.body || {}, req.user)
      const allPaid = data?.payments?.every((p) => p.status === 'paid')
      const message = allPaid ? 'Combined payment successful' : 'Combined payment incomplete'
      const code = allPaid ? 201 : 200
      return success(res, data, message, code)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/:id/remind',
  requireRoles('admin', 'navigator', 'doctor', 'medical'),
  async (req, res, next) => {
    try {
      const data = await sendPaymentReminder(req.params.id, req.user)
      return success(res, data, 'Payment reminder sent')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.get('/:id/pay-link', requireRoles('admin', 'navigator', 'doctor', 'medical'), async (req, res, next) => {
  try {
    const link = await createPayLinkForPayment(req.params.id)
    if (!link) return error(res, 'Pending payment not found', 404)
    return success(res, link, 'Pay link created')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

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

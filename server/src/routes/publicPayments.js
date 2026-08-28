import { Router } from 'express'
import { verifyPaymentPayToken } from '../utils/paymentPayToken.js'
import { paymentGatewayConfig, createPaymentGatewayOrder, verifyPaymentGateway } from '../services/paymentService.js'
import { resolvePublicPayBill } from '../services/paymentPayLinkService.js'
import { error, success } from '../utils/response.js'
import { User } from '../models/User.js'

const router = Router()

router.get('/pay/:token', async (req, res, next) => {
  try {
    const tokenData = verifyPaymentPayToken(req.params.token)
    if (!tokenData) return error(res, 'Invalid or expired pay link', 410)
    const bill = await resolvePublicPayBill(tokenData)
    return success(res, { bill, gateway: paymentGatewayConfig() }, 'Bill loaded')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/pay/:token/order', async (req, res, next) => {
  try {
    const tokenData = verifyPaymentPayToken(req.params.token)
    if (!tokenData) return error(res, 'Invalid or expired pay link', 410)
    const bill = await resolvePublicPayBill(tokenData)
    const actor =
      (await User.findOne({ email: 'admin@carepilot.local' })) ||
      (await User.findOne({ role: 'admin' }))
    if (!actor) return error(res, 'Payment system unavailable', 503)

    const items = []
    if (bill.appointment_id) items.push({ appointment_id: bill.appointment_id })
    else if (bill.pharmacy_order_id) items.push({ pharmacy_order_id: bill.pharmacy_order_id })

    const data = await createPaymentGatewayOrder({ items }, actor)
    return success(res, { ...data, bill }, 'Order created', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/pay/:token/verify', async (req, res, next) => {
  try {
    const tokenData = verifyPaymentPayToken(req.params.token)
    if (!tokenData) return error(res, 'Invalid or expired pay link', 410)
    await resolvePublicPayBill(tokenData)
    const actor =
      (await User.findOne({ email: 'admin@carepilot.local' })) ||
      (await User.findOne({ role: 'admin' }))
    if (!actor) return error(res, 'Payment system unavailable', 503)
    const data = await verifyPaymentGateway(req.body || {}, actor)
    return success(res, data, 'Payment verified', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

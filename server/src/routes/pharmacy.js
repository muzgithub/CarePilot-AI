import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  adjustStock,
  approveStockRequest,
  cancelOrder,
  cancelStockRequest,
  createMedicine,
  createOrder,
  createStockRequest,
  dispenseFromPrescription,
  dispenseStatusBoard,
  findMedicine,
  findOrder,
  fulfillOrder,
  listMedicines,
  listOrderableForPatient,
  listOrders,
  listStockRequests,
  rejectStockRequest,
  stockSummary,
  updateMedicine,
} from '../services/pharmacyService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)

router.get('/medicines', async (req, res, next) => {
  try {
    const data = await listMedicines(req.user, req.query)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post('/medicines', requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    const medicine = await createMedicine(req.body || {}, req.user)
    return success(res, { medicine }, 'Medicine created', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/medicines/:id', async (req, res, next) => {
  try {
    const medicine = await findMedicine(req.params.id)
    if (!medicine) return error(res, 'Medicine not found', 404)
    return success(res, { medicine })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.put('/medicines/:id', requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    const medicine = await updateMedicine(req.params.id, req.body || {}, req.user)
    return success(res, { medicine }, 'Medicine updated')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post(
  '/medicines/:id/adjust-stock',
  requireRoles('admin', 'navigator', 'medical'),
  async (req, res, next) => {
    try {
      const medicine = await adjustStock(req.params.id, req.body || {}, req.user)
      return success(res, { medicine }, 'Stock updated')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.get('/stock', requireRoles('admin', 'navigator', 'medical', 'doctor'), async (req, res, next) => {
  try {
    const data = await stockSummary(req.user)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/orderable', requireRoles('patient'), async (req, res, next) => {
  try {
    const data = await listOrderableForPatient(req.user, req.query.prescription_id)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.get('/orders', async (req, res, next) => {
  try {
    const data = await listOrders(req.user, req.query)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post(
  '/orders',
  requireRoles('admin', 'navigator', 'doctor', 'patient', 'medical'),
  async (req, res, next) => {
    try {
      const order = await createOrder(req.body || {}, req.user)
      return success(res, { order }, 'Order created', 201)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/dispense',
  requireRoles('admin', 'navigator', 'medical', 'doctor'),
  async (req, res, next) => {
    try {
      const result = await dispenseFromPrescription(req.body || {}, req.user)
      return success(res, result, 'Medicines dispensed to patient', 201)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.get(
  '/dispense-status',
  requireRoles('admin', 'navigator', 'medical', 'doctor'),
  async (req, res, next) => {
    try {
      const data = await dispenseStatusBoard(req.user, req.query)
      return success(res, data)
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.get('/stock-requests', requireRoles('admin', 'navigator', 'medical'), async (req, res, next) => {
  try {
    const data = await listStockRequests(req.user, req.query)
    return success(res, data)
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

router.post(
  '/stock-requests',
  requireRoles('admin', 'navigator', 'medical'),
  async (req, res, next) => {
    try {
      const request = await createStockRequest(req.body || {}, req.user)
      return success(res, { request }, 'Stock request sent to admin', 201)
    } catch (err) {
      if (err.status === 422) return error(res, err.message, 422, err.errors)
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/stock-requests/:id/approve',
  requireRoles('admin', 'navigator'),
  async (req, res, next) => {
    try {
      const result = await approveStockRequest(req.params.id, req.body || {}, req.user)
      return success(res, result, 'Stock added')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/stock-requests/:id/reject',
  requireRoles('admin', 'navigator'),
  async (req, res, next) => {
    try {
      const request = await rejectStockRequest(req.params.id, req.body || {}, req.user)
      return success(res, { request }, 'Stock request rejected')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/stock-requests/:id/cancel',
  requireRoles('admin', 'navigator', 'medical'),
  async (req, res, next) => {
    try {
      const request = await cancelStockRequest(req.params.id, req.user)
      return success(res, { request }, 'Stock request cancelled')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/orders/:id/fulfill',
  requireRoles('admin', 'navigator', 'doctor', 'medical'),
  async (req, res, next) => {
    try {
      const order = await fulfillOrder(req.params.id, req.user)
      return success(res, { order }, 'Order fulfilled')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.post(
  '/orders/:id/cancel',
  requireRoles('admin', 'navigator', 'doctor', 'patient', 'medical'),
  async (req, res, next) => {
    try {
      const order = await cancelOrder(req.params.id, req.user)
      return success(res, { order }, 'Order cancelled')
    } catch (err) {
      if (err.status) return error(res, err.message, err.status, err.errors)
      return next(err)
    }
  },
)

router.get('/orders/:id', async (req, res, next) => {
  try {
    const order = await findOrder(req.params.id, req.user)
    if (!order) return error(res, 'Order not found', 404)
    return success(res, { order })
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

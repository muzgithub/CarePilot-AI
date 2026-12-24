import { Router } from 'express'
import { Doctor } from '../models/Doctor.js'
import { authenticate, requireRoles } from '../middleware/auth.js'
import { cacheGet, cacheSet } from '../utils/memoryCache.js'
import { createContactEnquiry, createGuestBooking, listContactEnquiries, listGuestBookings, updateContactEnquiry, updateGuestBooking } from '../services/publicSiteService.js'
import { getPublicSiteContent, upsertSiteContent } from '../services/siteContentService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.get('/site-content', async (req, res, next) => {
  try {
    const lang = String(req.query.lang || 'en')
    res.set('Cache-Control', 'public, max-age=30')
    return success(res, await getPublicSiteContent(lang))
  } catch (err) {
    return next(err)
  }
})

router.get('/doctors', async (_req, res, next) => {
  try {
    res.set('Cache-Control', 'public, max-age=30')
    const cached = cacheGet('public:doctors')
    if (cached) return success(res, cached)
    const doctors = await Doctor.find({ is_active: true }).sort({ department: 1, full_name: 1 })
    const payload = {
      items: doctors.map((d) => d.toPublicJSON()),
    }
    cacheSet('public:doctors', payload, 30000)
    return success(res, payload)
  } catch (err) {
    return next(err)
  }
})

router.post('/contact-enquiries', async (req, res, next) => {
  try {
    const enquiry = await createContactEnquiry(req.body || {})
    return success(res, { enquiry }, 'Thank you — we received your message', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    return next(err)
  }
})

router.post('/guest-bookings', async (req, res, next) => {
  try {
    const booking = await createGuestBooking(req.body || {})
    return success(res, { booking }, 'Booking request received — our team will contact you', 201)
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    return next(err)
  }
})

router.get('/contact-enquiries', authenticate, requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    return success(res, await listContactEnquiries(req.user, req.query))
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.patch('/contact-enquiries/:id', authenticate, requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    return success(res, { enquiry: await updateContactEnquiry(req.user, req.params.id, req.body || {}) })
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.get('/guest-bookings', authenticate, requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    return success(res, await listGuestBookings(req.user, req.query))
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.patch('/guest-bookings/:id', authenticate, requireRoles('admin', 'navigator'), async (req, res, next) => {
  try {
    return success(res, { booking: await updateGuestBooking(req.user, req.params.id, req.body || {}) })
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

router.put('/site-content/:lang', authenticate, requireRoles('admin'), async (req, res, next) => {
  try {
    return success(res, await upsertSiteContent(req.user, req.params.lang, req.body?.content))
  } catch (err) {
    if (err.status) return error(res, err.message, err.status)
    return next(err)
  }
})

export default router

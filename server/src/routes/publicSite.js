import { Router } from 'express'
import { Doctor } from '../models/Doctor.js'
import { findDoctorPhoto } from '../services/doctorService.js'
import { authenticate, requireRoles } from '../middleware/auth.js'
import { cacheGet, cacheSet } from '../utils/memoryCache.js'
import { createContactEnquiry, createGuestBooking, listContactEnquiries, listGuestBookings, updateContactEnquiry, updateGuestBooking } from '../services/publicSiteService.js'
import { getPublicSiteContent, upsertSiteContent } from '../services/siteContentService.js'
import { chatWithPublicAssistant } from '../services/assistantChatService.js'
import { error, success } from '../utils/response.js'

const router = Router()

const CHAT_WINDOW_MS = 60 * 1000
const CHAT_PER_IP = 10
const CHAT_GLOBAL = 60
const chatHits = new Map()
let chatGlobal = { start: 0, count: 0 }

function allowPublicChat(ip) {
  const now = Date.now()
  if (now - chatGlobal.start > CHAT_WINDOW_MS) chatGlobal = { start: now, count: 0 }
  if (chatHits.size > 5000) {
    for (const [key, hit] of chatHits) if (now - hit.start > CHAT_WINDOW_MS) chatHits.delete(key)
  }
  let hit = chatHits.get(ip)
  if (!hit || now - hit.start > CHAT_WINDOW_MS) {
    hit = { start: now, count: 0 }
    chatHits.set(ip, hit)
  }
  if (hit.count >= CHAT_PER_IP || chatGlobal.count >= CHAT_GLOBAL) return false
  hit.count += 1
  chatGlobal.count += 1
  return true
}

router.post('/assistant/chat', async (req, res, next) => {
  if (!allowPublicChat(req.ip || 'unknown')) {
    return error(res, 'Too many questions. Please wait a minute and try again.', 429)
  }
  try {
    return success(res, await chatWithPublicAssistant(req.body || {}), 'Assistant reply ready')
  } catch (err) {
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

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

router.get('/doctors/:id/photo', async (req, res, next) => {
  try {
    const photo = await findDoctorPhoto(req.params.id)
    if (!photo) return error(res, 'Photo not found', 404)
    res.set('Content-Type', photo.content_type)
    res.set('X-Content-Type-Options', 'nosniff')
    res.set('Cross-Origin-Resource-Policy', 'cross-origin')
    res.set('Cache-Control', 'public, max-age=86400')
    return res.send(photo.data)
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

import { ContactEnquiry } from '../models/ContactEnquiry.js'
import { GuestBookingRequest } from '../models/GuestBookingRequest.js'
import { notifyAdmins } from './notificationService.js'
import { sendMail, wrapEmailHtml, appUrl } from './mailService.js'
import { env } from '../config/env.js'

function validationError(message, errors = {}) {
  const err = new Error(message)
  err.status = 422
  err.errors = errors
  throw err
}

export async function createContactEnquiry(payload = {}) {
  const full_name = String(payload.full_name || '').trim()
  const phone = String(payload.phone || '').trim()
  const email = String(payload.email || '').trim() || null
  const message = String(payload.message || '').trim()
  const lang = String(payload.lang || 'en').trim().slice(0, 5)

  const errors = {}
  if (!full_name) errors.full_name = 'Name is required'
  if (!phone) errors.phone = 'Phone is required'
  if (!message) errors.message = 'Message is required'
  if (Object.keys(errors).length) validationError('Validation failed', errors)

  const enquiry = await ContactEnquiry.create({
    full_name,
    phone,
    email,
    message,
    lang,
    status: 'new',
  })

  const summary = `${full_name} · ${phone}\n${message.slice(0, 280)}`
  await notifyAdmins('New contact enquiry', summary, 'urgent')

  if (email) {
    await sendMail({
      to: email,
      subject: 'We received your message — CarePilot Medical Center',
      text: `Hello ${full_name},\n\nThank you for contacting CarePilot Medical Center. Our team will respond during OPD hours.\n\nYour message:\n${message}`,
      html: wrapEmailHtml({
        title: 'Message received',
        greeting: `Hello ${full_name},`,
        bodyHtml: `<p>Thank you for contacting <strong>CarePilot Medical Center</strong>. Our front desk team will respond during OPD hours.</p><p style="margin-top:12px;padding:12px;background:#f1f5f9;border-radius:8px">${message.replace(/\n/g, '<br/>')}</p>`,
        ctaLabel: 'Visit our website',
        ctaUrl: appUrl('/'),
      }),
    })
  }

  if (env.adminEmail) {
    await sendMail({
      to: env.adminEmail,
      subject: `[CarePilot] Contact enquiry — ${full_name}`,
      text: summary,
      html: wrapEmailHtml({
        title: 'New contact enquiry',
        bodyHtml: `<p><strong>${full_name}</strong><br/>Phone: ${phone}${email ? `<br/>Email: ${email}` : ''}</p><p>${message.replace(/\n/g, '<br/>')}</p>`,
        ctaLabel: 'Open admin panel',
        ctaUrl: appUrl('/app/contact-enquiries'),
      }),
    })
  }

  return enquiry.toPublicJSON()
}

export async function listContactEnquiries(actor, { status, page = 1, perPage = 20 } = {}) {
  if (!['admin', 'navigator'].includes(actor.role)) {
    const err = new Error('Forbidden')
    err.status = 403
    throw err
  }

  const filter = {}
  if (status) filter.status = status

  const skip = (Math.max(1, Number(page)) - 1) * Math.min(50, Math.max(1, Number(perPage)))
  const limit = Math.min(50, Math.max(1, Number(perPage)))

  const [items, total, newCount] = await Promise.all([
    ContactEnquiry.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit),
    ContactEnquiry.countDocuments(filter),
    ContactEnquiry.countDocuments({ status: 'new' }),
  ])

  return {
    items: items.map((e) => e.toPublicJSON()),
    new_count: newCount,
    pagination: {
      page: Math.max(1, Number(page)),
      per_page: limit,
      total,
      total_pages: Math.max(1, Math.ceil(total / limit)),
    },
  }
}

export async function updateContactEnquiry(actor, id, payload = {}) {
  if (!['admin', 'navigator'].includes(actor.role)) {
    const err = new Error('Forbidden')
    err.status = 403
    throw err
  }

  const enquiry = await ContactEnquiry.findById(id)
  if (!enquiry) {
    const err = new Error('Enquiry not found')
    err.status = 404
    throw err
  }

  if (payload.status) enquiry.status = payload.status
  if (payload.admin_notes !== undefined) enquiry.admin_notes = payload.admin_notes || null
  await enquiry.save()
  return enquiry.toPublicJSON()
}

export async function createGuestBooking(payload = {}) {
  const full_name = String(payload.full_name || '').trim()
  const phone = String(payload.phone || '').trim()
  const email = String(payload.email || '').trim() || null
  const department = String(payload.department || '').trim()
  const preferred_date = String(payload.preferred_date || '').trim() || null
  const message = String(payload.message || '').trim() || null

  const errors = {}
  if (!full_name) errors.full_name = 'Name is required'
  if (!phone) errors.phone = 'Phone is required'
  if (!department) errors.department = 'Department is required'
  if (Object.keys(errors).length) validationError('Validation failed', errors)

  const booking = await GuestBookingRequest.create({
    full_name,
    phone,
    email,
    department,
    preferred_date,
    message,
    status: 'new',
  })

  const summary = `Guest booking: ${full_name} · ${department} · ${phone}${preferred_date ? ` · ${preferred_date}` : ''}`
  await notifyAdmins('Guest booking request', summary, 'urgent')

  return booking.toPublicJSON()
}

export async function listGuestBookings(actor, { status, page = 1, perPage = 20 } = {}) {
  if (!['admin', 'navigator'].includes(actor.role)) {
    const err = new Error('Forbidden')
    err.status = 403
    throw err
  }

  const filter = {}
  if (status) filter.status = status
  const skip = (Math.max(1, Number(page)) - 1) * 20
  const limit = 20

  const [items, total] = await Promise.all([
    GuestBookingRequest.find(filter).sort({ created_at: -1 }).skip(skip).limit(limit),
    GuestBookingRequest.countDocuments(filter),
  ])

  return {
    items: items.map((b) => b.toPublicJSON()),
    pagination: { page: Number(page), per_page: limit, total, total_pages: Math.ceil(total / limit) || 1 },
    new_count: await GuestBookingRequest.countDocuments({ status: 'new' }),
  }
}

export async function updateGuestBooking(actor, id, payload = {}) {
  if (!['admin', 'navigator'].includes(actor.role)) {
    const err = new Error('Forbidden')
    err.status = 403
    throw err
  }

  const booking = await GuestBookingRequest.findById(id)
  if (!booking) {
    const err = new Error('Guest booking not found')
    err.status = 404
    throw err
  }

  if (payload.status) booking.status = payload.status
  await booking.save()
  return booking.toPublicJSON()
}

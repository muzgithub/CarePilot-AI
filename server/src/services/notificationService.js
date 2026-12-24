import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { env } from '../config/env.js'
import { Doctor } from '../models/Doctor.js'
import { Notification } from '../models/Notification.js'
import { Patient } from '../models/Patient.js'
import { User } from '../models/User.js'
import { appUrl, sendMail, wrapEmailHtml } from './mailService.js'

function httpError(message, status, errors = null) {
  const err = new Error(message)
  err.status = status
  if (errors) err.errors = errors
  return err
}

function clip(text, max) {
  const s = String(text || '')
  return s.length <= max ? s : s.slice(0, max)
}

function mapRow(row, user = null) {
  return {
    id: row._id.toString(),
    user_id: row.user_id.toString(),
    user_email: user?.email || null,
    user_name: user?.full_name || null,
    title: row.title,
    body: row.body,
    channel: row.channel || 'in_app',
    recipient: row.recipient,
    delivery_status: row.delivery_status || 'sent',
    mock_preview: row.mock_preview,
    priority: row.priority || 'normal',
    is_read: Boolean(row.is_read),
    created_at: row.created_at,
  }
}

async function mapRows(rows) {
  const userIds = [...new Set(rows.map((row) => row.user_id?.toString()).filter(Boolean))]
  const users = userIds.length
    ? await User.find({ _id: { $in: userIds } }).select('email full_name').lean()
    : []
  const userMap = new Map(users.map((user) => [user._id.toString(), user]))
  return rows.map((row) => mapRow(row, userMap.get(row.user_id?.toString()) || null))
}

async function mapRowDoc(row) {
  const [mapped] = await mapRows([row])
  return mapped
}

function buildPreview(channel, title, body, recipient, target, mailResult) {
  if (channel === 'email') {
    const status = mailResult?.sent
      ? 'delivered via SMTP'
      : mailResult?.mocked
        ? 'queued (SMTP not configured — logged on server)'
        : mailResult?.error
          ? `failed: ${mailResult.error}`
          : 'processed'
    return `To: ${recipient}\nSubject: [CarePilot] ${title}\n\nHi ${target.full_name},\n\n${body}\n\n— CarePilot (${status})`
  }
  if (channel === 'sms') {
    const smsBody = clip(`CarePilot: ${title}. ${body}`, 160)
    return `To: ${recipient}\nSMS: ${smsBody}\n(SMS gateway not configured — preview only)`
  }
  if (channel === 'toast') {
    return `Toast → ${target.full_name}: ${title} — ${body}`
  }
  return `In-app → ${target.full_name}: ${title} — ${body}`
}

async function resolvePhone(userId) {
  const patient = await Patient.findOne({
    user_id: userId,
    phone: { $nin: [null, ''] },
  }).select('phone')
  if (patient?.phone) return patient.phone
  const doctor = await Doctor.findOne({
    user_id: userId,
    phone: { $nin: [null, ''] },
  }).select('phone')
  return doctor?.phone || null
}

/**
 * System / cross-role delivery — never Forbidden.
 * Supports also_email to dual-write in_app + email.
 */
export async function deliverToUser(input = {}) {
  let channel = String(input.channel || 'in_app').toLowerCase()
  const title = String(input.title || '').trim()
  const body = String(input.body || '').trim()
  let priority = String(input.priority || 'normal').toLowerCase()
  const targetUserId = input.user_id
  let recipient = String(input.recipient || '').trim()
  const alsoEmail = Boolean(input.also_email)
  const rawCta = input.cta_url ? String(input.cta_url) : '/app/notifications'
  const ctaUrl = /^https?:\/\//i.test(rawCta) ? rawCta : appUrl(rawCta)

  if (!targetUserId || !mongoose.isValidObjectId(targetUserId) || !title || !body) {
    return { notification: null, skipped: true }
  }
  if (!['toast', 'email', 'sms', 'in_app'].includes(channel)) channel = 'in_app'
  if (!['normal', 'urgent'].includes(priority)) priority = 'normal'

  const target = await User.findById(targetUserId).select('email full_name role')
  if (!target) return { notification: null, skipped: true }

  if (channel === 'email' && !recipient) recipient = target.email
  if (channel === 'sms' && !recipient) {
    recipient = (await resolvePhone(targetUserId)) || '+91-9000000000'
  }
  if ((channel === 'toast' || channel === 'in_app') && !recipient) {
    recipient = target.email
  }

  let mailResult = null
  if (channel === 'email') {
    mailResult = await sendMail({
      to: recipient || target.email,
      subject: `[CarePilot] ${title}`,
      text: `Hi ${target.full_name},\n\n${body}\n\nOpen: ${ctaUrl}\n\n— CarePilot`,
      html: wrapEmailHtml({
        title,
        greeting: `Hi ${target.full_name},`,
        bodyHtml: `<p>${body.replace(/\n/g, '<br/>')}</p>`,
        ctaLabel: input.cta_label || 'Open CarePilot',
        ctaUrl,
      }),
    })
  }

  const delivery = input.force_fail
    ? 'failed'
    : channel === 'email'
      ? mailResult?.sent
        ? 'sent'
        : mailResult?.mocked
          ? 'queued'
          : 'failed'
      : 'sent'

  const preview = buildPreview(channel, title, body, recipient, target, mailResult)

  const row = await Notification.create({
    user_id: targetUserId,
    title,
    body: clip(body, 1000),
    channel,
    recipient: recipient || null,
    delivery_status: delivery,
    mock_preview: preview,
    priority,
    is_read: false,
  })

  const notification = await mapRowDoc(row)
  const result = {
    notification,
    toast:
      channel === 'toast' || input.show_toast
        ? {
            title,
            body,
            channel,
            variant: delivery === 'failed' ? 'error' : 'success',
          }
        : null,
    mail: mailResult,
    mock: {
      channel,
      recipient,
      delivery_status: delivery,
      preview,
    },
  }

  // Dual channel: also create email when requested from in_app/toast
  if (alsoEmail && channel !== 'email') {
    try {
      result.email_copy = await deliverToUser({
        user_id: targetUserId,
        title,
        body,
        channel: 'email',
        priority,
        recipient: target.email,
        cta_url: ctaUrl,
        cta_label: input.cta_label,
      })
    } catch {
      // never break parent
    }
  }

  return result
}

export async function notifyAdmins(title, body, priority = 'urgent') {
  const admins = await User.find({
    role: { $in: ['admin', 'navigator'] },
    is_active: true,
  }).select('_id email')

  for (const admin of admins) {
    try {
      await deliverToUser({
        user_id: admin._id,
        channel: 'in_app',
        title,
        body,
        priority,
        also_email: true,
        cta_url: appUrl('/app/notifications'),
      })
    } catch {
      // never break parent flow
    }
  }

  // Always mirror critical admin alerts to configured ADMIN_EMAIL inbox
  const adminInbox = String(env.adminEmail || '').toLowerCase().trim()
  if (adminInbox && !admins.some((a) => String(a.email).toLowerCase() === adminInbox)) {
    try {
      await sendMail({
        to: adminInbox,
        subject: `[CarePilot] ${title}`,
        text: `${body}\n\nOpen: ${appUrl('/app/notifications')}`,
        html: wrapEmailHtml({
          title,
          greeting: 'Hello Admin,',
          bodyHtml: `<p>${body}</p>`,
          ctaLabel: 'Open messages',
          ctaUrl: appUrl('/app/notifications'),
        }),
      })
    } catch {
      // ignore
    }
  }
}

export async function listNotifications(actor, query = {}) {
  const page = Math.max(1, Number(query.page) || 1)
  const perPage = Math.min(50, Math.max(5, Number(query.per_page || query.perPage) || 10))

  let userId = actor._id
  if (['admin', 'navigator'].includes(actor.role) && query.user_id && mongoose.isValidObjectId(query.user_id)) {
    userId = query.user_id
  }

  const filter = { user_id: userId }
  if (query.channel) filter.channel = query.channel
  if (query.unread === '1' || query.unread === 1 || query.unread === true) {
    filter.is_read = false
  }

  const [total, rows, unread_count] = await Promise.all([
    Notification.countDocuments(filter),
    Notification.find(filter)
      .sort({ created_at: -1 })
      .skip((page - 1) * perPage)
      .limit(perPage),
    Notification.countDocuments({ user_id: actor._id, is_read: false }),
  ])

  return {
    items: await mapRows(rows),
    pagination: {
      page,
      per_page: perPage,
      total,
      total_pages: Math.max(1, Math.ceil(total / perPage)),
    },
    unread_count,
    channels: ['toast', 'email', 'sms', 'in_app'],
    disclaimer: DISCLAIMER,
  }
}

export async function unreadCount(actor) {
  const count = await Notification.countDocuments({ user_id: actor._id, is_read: false })
  return { unread_count: count }
}

export async function findNotification(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await Notification.findById(id)
  if (!row) return null
  if (String(row.user_id) !== String(actor._id) && !['admin', 'navigator'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  const mapped = await mapRowDoc(row)
  mapped.disclaimer = DISCLAIMER
  return mapped
}

export async function sendNotification(input, actor) {
  const channel = String(input.channel || 'toast').toLowerCase()
  const title = String(input.title || '').trim()
  const body = String(input.body || '').trim()
  const priority = String(input.priority || 'normal').toLowerCase()
  let targetUserId = input.user_id && mongoose.isValidObjectId(input.user_id) ? input.user_id : actor._id
  const recipient = String(input.recipient || '').trim()
  const alsoEmail = input.also_email !== undefined ? Boolean(input.also_email) : channel === 'email' ? false : true

  const errors = {}
  if (!['toast', 'email', 'sms', 'in_app'].includes(channel)) {
    errors.channel = 'Channel must be toast, email, sms, or in_app.'
  }
  if (!['normal', 'urgent'].includes(priority)) {
    errors.priority = 'Priority must be normal or urgent.'
  }
  if (!title) errors.title = 'Title is required.'
  if (!body) errors.body = 'Body is required.'
  if (
    String(targetUserId) !== String(actor._id) &&
    !['admin', 'navigator', 'doctor', 'medical'].includes(actor.role)
  ) {
    errors.user_id = 'You can only notify yourself.'
  }
  if (Object.keys(errors).length) throw httpError('Validation failed', 422, errors)

  return deliverToUser({
    user_id: targetUserId,
    title,
    body,
    channel,
    priority,
    recipient,
    force_fail: Boolean(input.force_fail),
    show_toast: Boolean(input.show_toast),
    also_email: alsoEmail && channel !== 'email',
    cta_url: input.cta_url,
    cta_label: input.cta_label,
  })
}

/** Admin: send care reminder to a user (in-app + email). */
export async function sendReminder(input, actor) {
  if (!['admin', 'navigator'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  const targetUserId = input.user_id
  const title = String(input.title || 'Care reminder').trim()
  const body = String(input.body || '').trim()
  if (!targetUserId || !mongoose.isValidObjectId(targetUserId) || !body) {
    throw httpError('Validation failed', 422, {
      user_id: !targetUserId ? 'User is required.' : undefined,
      body: !body ? 'Reminder message is required.' : undefined,
    })
  }

  const inApp = await deliverToUser({
    user_id: targetUserId,
    channel: 'in_app',
    title,
    body,
    priority: 'urgent',
    also_email: true,
    show_toast: true,
    cta_url: appUrl('/app/follow-ups'),
    cta_label: 'View reminders',
  })

  return inApp
}

/** Staff: payment reminder for a pending bill — in-app + email to patient. */
export async function sendPaymentReminder(paymentId, actor) {
  if (!['admin', 'navigator', 'doctor', 'medical'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  if (!mongoose.isValidObjectId(paymentId)) {
    throw httpError('Payment not found', 404)
  }

  const { Payment } = await import('../models/Payment.js')
  const payment = await Payment.findById(paymentId)
  if (!payment || payment.status !== 'pending') {
    throw httpError('Pending payment not found', 404)
  }

  if (actor.role === 'doctor') {
    const { doctorAccessiblePatientIds } = await import('./patientService.js')
    const ids = await doctorAccessiblePatientIds(actor._id)
    if (!ids.some((id) => String(id) === String(payment.patient_id))) {
      throw httpError('Forbidden', 403)
    }
  }
  if (actor.role === 'medical' && !payment.pharmacy_order_id) {
    throw httpError('Forbidden', 403)
  }

  const patient = await Patient.findById(payment.patient_id)
  if (!patient?.user_id) {
    throw httpError('Patient has no login for email reminder', 400)
  }

  const amount = Number(payment.amount || 0).toFixed(2)
  const bill =
    payment.appointment_id ? 'Doctor fee' : payment.pharmacy_order_id ? 'Medicine fee' : 'bill'

  const { createPayLinkForPayment } = await import('./paymentPayLinkService.js')
  const payLink = await createPayLinkForPayment(paymentId)

  return deliverToUser({
    user_id: patient.user_id,
    channel: 'in_app',
    title: 'Payment reminder',
    body: `Friendly reminder: ₹${amount} is still pending for your ${bill} (${payment.payment_number}).${payLink?.url ? ` Pay online: ${payLink.url}` : ' Please open Payments to complete checkout.'}`,
    priority: 'urgent',
    also_email: true,
    show_toast: true,
    cta_url: payLink?.url || '/app/payments',
    cta_label: 'Pay now',
  })
}

export async function markRead(id, actor) {
  const note = await findNotification(id, actor)
  if (!note) throw httpError('Notification not found', 404)
  await Notification.updateOne({ _id: id, user_id: note.user_id }, { $set: { is_read: true } })
  return findNotification(id, actor)
}

export async function markAllRead(actor) {
  const result = await Notification.updateMany(
    { user_id: actor._id, is_read: false },
    { $set: { is_read: true } },
  )
  return { updated: result.modifiedCount || 0 }
}

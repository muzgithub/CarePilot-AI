import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { Doctor } from '../models/Doctor.js'
import { Notification } from '../models/Notification.js'
import { Patient } from '../models/Patient.js'
import { User } from '../models/User.js'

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

async function mapRow(row) {
  const user = await User.findById(row.user_id).select('email full_name')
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

function buildMockPreview(channel, title, body, recipient, target) {
  if (channel === 'email') {
    return `To: ${recipient}\nSubject: [CarePilot] ${title}\n\nHi ${target.full_name},\n\n${body}\n\n— CarePilot (mock email, not delivered)`
  }
  if (channel === 'sms') {
    const smsBody = clip(`CarePilot: ${title}. ${body}`, 160)
    return `To: ${recipient}\nSMS: ${smsBody}\n(mock SMS, not delivered)`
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
 * Safe to call from services without killing the parent request.
 */
export async function deliverToUser(input = {}) {
  let channel = String(input.channel || 'in_app').toLowerCase()
  const title = String(input.title || '').trim()
  const body = String(input.body || '').trim()
  let priority = String(input.priority || 'normal').toLowerCase()
  const targetUserId = input.user_id
  let recipient = String(input.recipient || '').trim()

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

  const preview = buildMockPreview(channel, title, body, recipient, target)
  const delivery = input.force_fail ? 'failed' : 'sent'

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

  const notification = await mapRow(row)
  return {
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
    mock: {
      channel,
      recipient,
      delivery_status: delivery,
      preview,
    },
  }
}

export async function notifyAdmins(title, body, priority = 'urgent') {
  const admins = await User.find({
    role: { $in: ['admin', 'navigator'] },
    is_active: true,
  }).select('_id')
  for (const admin of admins) {
    try {
      await deliverToUser({
        user_id: admin._id,
        channel: 'in_app',
        title,
        body,
        priority,
      })
    } catch {
      // never break parent flow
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

  const total = await Notification.countDocuments(filter)
  const rows = await Notification.find(filter)
    .sort({ created_at: -1 })
    .skip((page - 1) * perPage)
    .limit(perPage)

  const unread_count = await Notification.countDocuments({ user_id: actor._id, is_read: false })

  return {
    items: await Promise.all(rows.map(mapRow)),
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

export async function findNotification(id, actor) {
  if (!mongoose.isValidObjectId(id)) return null
  const row = await Notification.findById(id)
  if (!row) return null
  if (String(row.user_id) !== String(actor._id) && !['admin', 'navigator'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }
  const mapped = await mapRow(row)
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

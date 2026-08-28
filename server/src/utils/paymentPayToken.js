import crypto from 'crypto'
import { env } from '../config/env.js'

function b64url(input) {
  return Buffer.from(input).toString('base64url')
}

function fromB64url(input) {
  return Buffer.from(input, 'base64url').toString('utf8')
}

function sign(payload) {
  return crypto.createHmac('sha256', env.jwtSecret).update(payload).digest('base64url')
}

/** Signed guest-pay token (7-day default). */
export function createPaymentPayToken(data, { ttlHours = 168 } = {}) {
  const body = {
    pid: data.patient_id,
    aid: data.appointment_id || null,
    oid: data.pharmacy_order_id || null,
    pay: data.payment_id || null,
    exp: Date.now() + ttlHours * 60 * 60 * 1000,
  }
  const payload = b64url(JSON.stringify(body))
  const sig = sign(payload)
  return `${payload}.${sig}`
}

export function verifyPaymentPayToken(token) {
  const raw = String(token || '').trim()
  const [payload, sig] = raw.split('.')
  if (!payload || !sig) return null
  if (sign(payload) !== sig) return null
  try {
    const data = JSON.parse(fromB64url(payload))
    if (!data.exp || Date.now() > Number(data.exp)) return null
    if (!data.pid && !data.pay) return null
    return data
  } catch {
    return null
  }
}

export function publicPayUrl(token) {
  const base = (env.clientOrigin || 'http://localhost:5180').replace(/\/$/, '')
  return `${base}/pay/${token}`
}

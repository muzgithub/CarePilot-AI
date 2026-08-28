import Razorpay from 'razorpay'
import crypto from 'crypto'
import { env } from '../config/env.js'

let client = null

export function isRazorpayConfigured() {
  return Boolean(env.razorpayKeyId && env.razorpayKeySecret)
}

export function getRazorpayClient() {
  if (!isRazorpayConfigured()) return null
  if (!client) {
    client = new Razorpay({
      key_id: env.razorpayKeyId,
      key_secret: env.razorpayKeySecret,
    })
  }
  return client
}

export function razorpayPublicConfig() {
  return {
    enabled: isRazorpayConfigured(),
    key_id: isRazorpayConfigured() ? env.razorpayKeyId : null,
    mode: env.razorpayKeyId?.startsWith('rzp_live_') ? 'live' : 'test',
    currency: 'INR',
    name: 'CarePilot Medical Center',
    description: 'Hospital bill payment',
  }
}

export async function createRazorpayOrder({ amountPaise, receipt, notes = {} }) {
  const rz = getRazorpayClient()
  if (!rz) throw new Error('Razorpay is not configured')
  return rz.orders.create({
    amount: Math.max(1, Math.round(amountPaise)),
    currency: 'INR',
    receipt: String(receipt).slice(0, 40),
    notes,
  })
}

export function verifyRazorpaySignature({ orderId, paymentId, signature }) {
  if (!isRazorpayConfigured()) return false
  const body = `${orderId}|${paymentId}`
  const expected = crypto
    .createHmac('sha256', env.razorpayKeySecret)
    .update(body)
    .digest('hex')
  return expected === signature
}

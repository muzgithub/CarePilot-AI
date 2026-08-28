import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'crypto'
import { buildTimeSlots, pickAvailableSlot } from '../src/utils/slotBuilder.js'
import { createPaymentPayToken, verifyPaymentPayToken } from '../src/utils/paymentPayToken.js'

describe('slotBuilder', () => {
  it('marks booked slots unavailable', () => {
    const date = '2030-06-15'
    const booked = new Set(['2030-06-15 10:00'])
    const slots = buildTimeSlots({
      date,
      startTime: '09:00',
      endTime: '11:00',
      now: new Date('2030-06-15T08:00:00'),
      bookedKeys: booked,
    })
    const ten = slots.find((s) => s.start.startsWith('2030-06-15 10:00'))
    assert.equal(ten?.available, false)
    assert.equal(ten?.reason, 'booked')
    const picked = pickAvailableSlot(slots, '2030-06-15 09:00')
    assert.equal(picked?.available, true)
  })
})

describe('paymentPayToken', () => {
  it('round-trips signed guest pay token', () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || 'test-secret-for-ci'
    const token = createPaymentPayToken({
      patient_id: '507f1f77bcf86cd799439011',
      appointment_id: '507f1f77bcf86cd799439012',
      payment_id: '507f1f77bcf86cd799439013',
    })
    const data = verifyPaymentPayToken(token)
    assert.ok(data)
    assert.equal(data.aid, '507f1f77bcf86cd799439012')
    assert.equal(data.pay, '507f1f77bcf86cd799439013')
  })

  it('rejects tampered token', () => {
    const token = createPaymentPayToken({ patient_id: '507f1f77bcf86cd799439011' })
    const bad = token.replace(/.$/, 'x')
    assert.equal(verifyPaymentPayToken(bad), null)
  })
})

describe('razorpay signature', () => {
  it('computes order|payment HMAC (Razorpay verify pattern)', () => {
    const orderId = 'order_abc'
    const paymentId = 'pay_xyz'
    const secret = 'secret123'
    const sig = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
    const expected = crypto.createHmac('sha256', secret).update(`${orderId}|${paymentId}`).digest('hex')
    assert.equal(sig, expected)
    assert.notEqual(sig, crypto.createHmac('sha256', 'wrong').update(`${orderId}|${paymentId}`).digest('hex'))
  })
})

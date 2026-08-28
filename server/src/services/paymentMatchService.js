/** Match OCR invoice/lab bill amounts to patient payments. */
import mongoose from 'mongoose'
import { Payment } from '../models/Payment.js'

export function extractAmountsFromText(text) {
  const amounts = []
  const re = /(?:₹|Rs\.?\s*|INR\s*)([\d,]+(?:\.\d{1,2})?)/gi
  let m
  while ((m = re.exec(String(text || ''))) !== null) {
    const n = Number(String(m[1]).replace(/,/g, ''))
    if (Number.isFinite(n) && n > 0) amounts.push(n)
  }
  return [...new Set(amounts)]
}

export async function matchReportToPayment(patientId, extractedText) {
  if (!mongoose.isValidObjectId(patientId)) return null
  const amounts = extractAmountsFromText(extractedText)
  if (!amounts.length) return null

  for (const amount of amounts) {
    const payment = await Payment.findOne({
      patient_id: patientId,
      status: { $in: ['pending', 'paid'] },
      amount: { $gte: amount - 0.01, $lte: amount + 0.01 },
    }).sort({ status: 1, created_at: -1 })
    if (payment) {
      return {
        payment_id: payment._id.toString(),
        payment_number: payment.payment_number,
        amount: payment.amount,
        status: payment.status,
        detected_amount: amount,
      }
    }
  }
  return null
}

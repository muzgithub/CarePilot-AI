/** Razorpay Checkout.js loader + open checkout (test/live keys from server). */

let scriptPromise = null

function loadRazorpayScript() {
  if (window.Razorpay) return Promise.resolve()
  if (scriptPromise) return scriptPromise
  scriptPromise = new Promise((resolve, reject) => {
    const s = document.createElement('script')
    s.src = 'https://checkout.razorpay.com/v1/checkout.js'
    s.async = true
    s.onload = () => resolve()
    s.onerror = () => reject(new Error('Could not load Razorpay checkout'))
    document.body.appendChild(s)
  })
  return scriptPromise
}

/**
 * @param {object} opts
 * @param {string} opts.keyId
 * @param {string} opts.orderId
 * @param {number} opts.amountPaise
 * @param {string} opts.patientName
 * @param {string} [opts.patientEmail]
 * @param {string} [opts.patientPhone]
 * @param {string} [opts.description]
 */
export async function openRazorpayCheckout(opts) {
  await loadRazorpayScript()
  if (!window.Razorpay) throw new Error('Razorpay unavailable')

  return new Promise((resolve, reject) => {
    const rzp = new window.Razorpay({
      key: opts.keyId,
      amount: opts.amountPaise,
      currency: 'INR',
      name: 'CarePilot Medical Center',
      description: opts.description || 'Hospital bill payment',
      order_id: opts.orderId,
      prefill: {
        name: opts.patientName || '',
        email: opts.patientEmail || '',
        contact: opts.patientPhone || '',
      },
      theme: { color: '#14b8a6' },
      modal: {
        ondismiss: () => reject(new Error('Payment cancelled')),
      },
      handler(response) {
        resolve({
          razorpay_order_id: response.razorpay_order_id,
          razorpay_payment_id: response.razorpay_payment_id,
          razorpay_signature: response.razorpay_signature,
        })
      },
    })
    rzp.on('payment.failed', (resp) => {
      reject(new Error(resp?.error?.description || 'Payment failed'))
    })
    rzp.open()
  })
}

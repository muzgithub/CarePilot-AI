export const INVOICE_I18N = {
  en: {
    title: 'TAX INVOICE',
    combinedTitle: 'COMBINED INVOICE',
    subtitle: 'Official receipt',
    combinedSubtitle: 'Multi-bill checkout',
    billDetails: 'Bill details',
    amount: 'Amount (₹)',
    subtotal: 'Subtotal',
    channel: 'Payment channel',
    method: 'Method',
    receivedBy: 'Received by',
    reference: 'Reference',
    gatewayId: 'Gateway ID',
    totalPaid: 'TOTAL PAID',
    billTo: 'Bill to',
    patientId: 'Patient ID',
    status: 'Status',
    payment: 'Payment',
    doctor: 'Doctor',
    paid: 'PAID ✓',
    type: 'Type',
  },
  ta: {
    title: 'வரி விலைப்பட்டியல்',
    combinedTitle: 'ஒருங்கிணைந்த விலைப்பட்டியல்',
    subtitle: 'அதிகாரப்பூர்வ ரசீது',
    combinedSubtitle: 'பல பில் செலுத்துதல்',
    billDetails: 'பில் விவரங்கள்',
    amount: 'தொகை (₹)',
    subtotal: 'துணை மொத்தம்',
    channel: 'கட்டண வழி',
    method: 'முறை',
    receivedBy: 'பெற்றவர்',
    reference: 'குறிப்பு',
    gatewayId: 'கேட்வே ID',
    totalPaid: 'மொத்தம் செலுத்தப்பட்டது',
    billTo: 'பில் பெறுபவர்',
    patientId: 'நோயாளி ID',
    status: 'நிலை',
    payment: 'கட்டணம்',
    doctor: 'மருத்துவர்',
    paid: 'செலுத்தப்பட்டது ✓',
    type: 'வகை',
  },
  hi: {
    title: 'कर चालान',
    combinedTitle: 'संयुक्त चालान',
    subtitle: 'आधिकारिक रसीद',
    combinedSubtitle: 'एक साथ कई बिल',
    billDetails: 'बिल विवरण',
    amount: 'राशि (₹)',
    subtotal: 'उप-योग',
    channel: 'भुगतान माध्यम',
    method: 'तरीका',
    receivedBy: 'प्राप्तकर्ता',
    reference: 'संदर्भ',
    gatewayId: 'गेटवे ID',
    totalPaid: 'कुल भुगतान',
    billTo: 'बिल प्राप्तकर्ता',
    patientId: 'रोगी ID',
    status: 'स्थिति',
    payment: 'भुगतान',
    doctor: 'डॉक्टर',
    paid: 'भुगतान ✓',
    type: 'प्रकार',
  },
}

export function invoiceLabels(locale = 'en') {
  return INVOICE_I18N[locale] || INVOICE_I18N.en
}

export function readInvoiceLocale() {
  try {
    const lang = localStorage.getItem('carepilot_lang') || 'en'
    return ['en', 'ta', 'hi'].includes(lang) ? lang : 'en'
  } catch {
    return 'en'
  }
}

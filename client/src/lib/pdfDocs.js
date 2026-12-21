import { jsPDF } from 'jspdf'
import { formatINRNumber } from './currency.js'
import { drawPdfINR, formatINRPdfText } from './pdfRupee.js'
import { invoiceLabels, readInvoiceLocale } from './invoiceI18n.js'
import { loadCarePilotLogoDataUrl } from './invoiceLogo.js'

const BRAND = {
  name: 'CarePilot',
  clinic: 'CarePilot Medical Center',
  tagline: 'AI-guided hospital care navigation',
  address: '123 Health Avenue, Chennai, Tamil Nadu 600001',
  phone: '+91 44 4000 0000',
  email: 'billing@carepilot.local',
  gstin: '33AABCC1234D1Z5',
  teal: [20, 184, 166],
  tealDark: [13, 148, 136],
  indigo: [99, 102, 241],
  slate: [71, 85, 105],
  light: [248, 250, 252],
  border: [226, 232, 240],
}

function addWrapped(doc, text, x, y, maxWidth, lineHeight = 5) {
  const lines = doc.splitTextToSize(String(text || ''), maxWidth)
  doc.text(lines, x, y)
  return y + lines.length * lineHeight
}

function ensureSpace(doc, y, need = 20) {
  if (y + need > 275) {
    doc.addPage()
    drawPageFooter(doc)
    return 48
  }
  return y
}

function paymentChannelLabel(payment) {
  if (payment.payment_channel === 'razorpay') return 'Online · Razorpay'
  if (payment.payment_channel === 'manual') {
    const who = payment.received_by_name || 'Staff'
    const role = payment.received_by_role ? ` (${payment.received_by_role})` : ''
    return `Manual desk · Received by ${who}${role}`
  }
  return 'Demo checkout (simulated)'
}

function drawPageFooter(doc, disclaimer) {
  const pageCount = doc.getNumberOfPages()
  for (let i = 1; i <= pageCount; i += 1) {
    doc.setPage(i)
    doc.setDrawColor(...BRAND.border)
    doc.setLineWidth(0.2)
    doc.line(14, 282, 196, 282)
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7)
    doc.setTextColor(...BRAND.slate)
    doc.text(BRAND.name, 14, 287)
    doc.text(`Page ${i} of ${pageCount}`, 196, 287, { align: 'right' })
    doc.text(
      disclaimer ||
        'Simulated receipt only — no real charge. Not a medical diagnosis; consult a licensed doctor.',
      14,
      291,
      { maxWidth: 180 },
    )
  }
}

async function drawInvoiceHeader(doc, { title, subtitle, receiptNo, paidAt, logoDataUrl, status = 'PAID' }) {
  doc.setFillColor(15, 23, 42)
  doc.rect(0, 0, 210, 48, 'F')
  doc.setFillColor(...BRAND.tealDark)
  doc.rect(0, 46, 210, 2.5, 'F')

  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', 14, 9, 22, 22)
  }

  const textX = logoDataUrl ? 40 : 14
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(17)
  doc.setTextColor(255, 255, 255)
  doc.text(BRAND.name, textX, 16)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(203, 213, 225)
  doc.text(BRAND.clinic, textX, 22)
  doc.text(`${BRAND.address} · GSTIN: ${BRAND.gstin}`, textX, 27.5)
  doc.text(`${BRAND.phone} · ${BRAND.email}`, textX, 33)

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(19)
  doc.setTextColor(...BRAND.teal)
  doc.text(title, 196, 15, { align: 'right' })

  const pillText = String(status || 'PAID').toUpperCase()
  const isPaid = pillText === 'PAID'
  doc.setFillColor(...(isPaid ? [16, 185, 129] : [245, 158, 11]))
  doc.roundedRect(170, 18, 26, 6.5, 2, 2, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(255, 255, 255)
  doc.text(pillText, 183, 22.5, { align: 'center' })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8.5)
  doc.setTextColor(203, 213, 225)
  if (subtitle) doc.text(subtitle, 196, 30, { align: 'right' })
  if (receiptNo) doc.text(`# ${receiptNo}`, 196, 35.5, { align: 'right' })
  if (paidAt) doc.text(formatPaidAt(paidAt), 196, 41, { align: 'right' })
}

function drawMetaGrid(doc, y, entries) {
  const cols = 2
  const colW = 89
  const rowH = 11
  const rows = Math.ceil(entries.length / cols)
  const boxH = 6 + rows * rowH
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(...BRAND.border)
  doc.roundedRect(14, y, 182, boxH, 2, 2, 'FD')

  entries.forEach(([label, value], idx) => {
    const col = idx % cols
    const row = Math.floor(idx / cols)
    const x = 18 + col * colW
    const ly = y + 8 + row * rowH
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(7.5)
    doc.setTextColor(...BRAND.slate)
    doc.text(String(label).toUpperCase(), x, ly)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9)
    doc.setTextColor(15, 23, 42)
    doc.text(String(value || '-'), x, ly + 4.5, { maxWidth: colW - 6 })
  })
  return y + boxH + 6
}

async function drawLineItemsTable(doc, y, lineItems) {
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(10)
  doc.setTextColor(...BRAND.tealDark)
  doc.text('Bill details', 14, y)
  y += 6

  doc.setFillColor(...BRAND.tealDark)
  doc.roundedRect(14, y, 182, 8.5, 1.5, 1.5, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(255, 255, 255)
  doc.text('#', 17, y + 5.7)
  doc.text('Description', 25, y + 5.7)
  doc.text('Bill Type', 130, y + 5.7)
  doc.text('Amount (INR)', 194, y + 5.7, { align: 'right' })
  y += 10.5

  for (let idx = 0; idx < lineItems.length; idx += 1) {
    const item = lineItems[idx]
    y = ensureSpace(doc, y, 16)
    const desc = item.description || item.label || item.payment_number || '-'
    const descLines = doc.splitTextToSize(String(desc), 98)
    const rowH = Math.max(12, descLines.length * 4.5 + 4)
    if (idx % 2 === 0) {
      doc.setFillColor(248, 250, 252)
      doc.rect(14, y - 2, 182, rowH, 'F')
    }
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(15, 23, 42)
    doc.text(String(idx + 1), 16, y + 4)
    doc.text(descLines, 24, y + 4)
    doc.setTextColor(...BRAND.slate)
    doc.text(item.bill_label || item.bill_type || '-', 130, y + 4)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(15, 23, 42)
    await drawPdfINR(doc, 194, y + 4, item.amount, { align: 'right', fontSize: 8.5 })
    y += rowH
  }

  return y + 4
}

function paymentChannelShort(payment) {
  if (payment.payment_channel === 'razorpay') return 'Online (Razorpay)'
  if (payment.payment_channel === 'manual') return 'Manual desk'
  return 'Demo checkout'
}

async function drawTotals(doc, y, subtotal, method, reference, _channelLabel, payment) {
  y = ensureSpace(doc, y, 56)
  const rows = [
    ['Subtotal', formatINRNumber(subtotal)],
    ['Payment channel', paymentChannelShort(payment || {})],
    ['Method', String(method || '-').toUpperCase()],
  ]
  if (payment?.received_by_name) {
    rows.push([
      'Received by',
      `${payment.received_by_name}${payment.received_by_role ? ` (${payment.received_by_role})` : ''}`,
    ])
  }
  if (reference) rows.push(['Reference', reference])
  if (payment?.gateway_payment_id) rows.push(['Gateway ID', payment.gateway_payment_id])

  const cardX = 100
  const cardW = 96
  const cardH = rows.length * 7.5 + 8
  doc.setFillColor(248, 250, 252)
  doc.setDrawColor(...BRAND.border)
  doc.roundedRect(cardX, y, cardW, cardH, 2.5, 2.5, 'FD')

  let ry = y + 7
  for (const [label, val] of rows) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(8.5)
    doc.setTextColor(...BRAND.slate)
    doc.text(label, cardX + 5, ry)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(15, 23, 42)
    if (label === 'Subtotal') {
      await drawPdfINR(doc, cardX + cardW - 5, ry, subtotal, { align: 'right', fontSize: 8.5 })
    } else {
      doc.text(String(val), cardX + cardW - 5, ry, { align: 'right', maxWidth: 56 })
    }
    ry += 7.5
  }

  const totalY = y + cardH + 4
  doc.setFillColor(15, 23, 42)
  doc.roundedRect(cardX, totalY, cardW, 14, 2.5, 2.5, 'F')
  doc.setFillColor(...BRAND.tealDark)
  doc.roundedRect(cardX, totalY, 4, 14, 1, 1, 'F')
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(11)
  doc.setTextColor(255, 255, 255)
  doc.text('TOTAL PAID', cardX + 9, totalY + 9)
  await drawPdfINR(doc, cardX + cardW - 5, totalY + 9, subtotal, {
    align: 'right',
    fontSize: 12,
    color: [20, 184, 166],
  })
  return totalY + 22
}

function formatPaidAt(value) {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value))
  } catch {
    return String(value || '-')
  }
}

function buildLineItemsFromPayment(payment) {
  if (payment.batch_payments?.length > 1) {
    return payment.batch_payments.map((p) => ({
      description:
        p.appointment_number ||
        p.pharmacy_order_number ||
        p.prescription_number ||
        p.payment_number,
      bill_label: p.bill_label || p.bill_type,
      bill_type: p.bill_type,
      amount: p.amount,
      payment_number: p.payment_number,
    }))
  }
  return [
    {
      description:
        payment.appointment_number ||
        payment.pharmacy_order_number ||
        payment.prescription_number ||
        payment.payment_number,
      bill_label: payment.bill_label || payment.bill_type,
      bill_type: payment.bill_type,
      amount: payment.amount,
      payment_number: payment.payment_number,
    },
  ]
}

async function renderBrandedInvoice(doc, payment, { title, subtitle, locale } = {}) {
  const lang = locale || readInvoiceLocale()
  const L = invoiceLabels(lang)
  const logoDataUrl = await loadCarePilotLogoDataUrl()
  const lineItems = buildLineItemsFromPayment(payment)
  const total =
    payment.batch_total != null
      ? Number(payment.batch_total)
      : lineItems.reduce((s, i) => s + Number(i.amount || 0), 0)
  const isCombined = lineItems.length > 1
  const channel = paymentChannelLabel(payment)

  await drawInvoiceHeader(doc, {
    title: title || (isCombined ? L.combinedTitle : L.title),
    subtitle: isCombined ? `${L.combinedSubtitle} · ${lineItems.length} bills` : subtitle || L.subtitle,
    receiptNo: payment.payment_number || payment.id,
    paidAt: payment.paid_at,
    logoDataUrl,
  })

  let y = 52
  y = drawMetaGrid(doc, y, [
    [L.billTo, payment.patient_name || '-'],
    [L.patientId, payment.patient_code || '-'],
    [L.status, payment.status === 'paid' ? L.paid : String(payment.status || '').toUpperCase()],
    [L.payment, channel],
    [L.doctor, payment.doctor_name ? `Dr. ${payment.doctor_name}` : '-'],
    ['GSTIN', BRAND.gstin],
  ])

  y = await drawLineItemsTable(doc, y, lineItems)
  y = await drawTotals(doc, y, total, payment.method, payment.reference, channel, payment)

  y = ensureSpace(doc, y, 20)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...BRAND.slate)
  y = addWrapped(doc, BRAND.address, 14, y, 182, 4)
  if (payment.manual_note) {
    y += 2
    y = addWrapped(doc, `Note: ${payment.manual_note}`, 14, y, 182, 4)
  }

  drawPageFooter(doc, payment.disclaimer)
}

/** Download branded PDF invoice for one or combined payment. */
export async function downloadInvoicePdf(payment) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  await renderBrandedInvoice(doc, payment)
  const suffix = payment.is_combined || payment.batch_payments?.length > 1 ? 'Combined' : 'Invoice'
  doc.save(`CarePilot-${suffix}-${payment.payment_number || payment.id}.pdf`)
}

/** Download combined receipt from batch checkout result. */
export async function downloadCombinedInvoicePdf(batch) {
  const payments = batch?.payments || batch?.batch_payments || []
  if (!payments.length) return
  const primary = payments[0]
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  await renderBrandedInvoice(
    doc,
    {
      ...primary,
      batch_payments: payments,
      batch_total: batch.total ?? payments.reduce((s, p) => s + Number(p.amount || 0), 0),
      payment_number:
        payments.length > 1
          ? `CP-BATCH-${String(batch.batch_group_id || primary.batch_group_id || '').slice(0, 8).toUpperCase()}`
          : primary.payment_number,
      paid_at: batch.paid_at || primary.paid_at,
      method: batch.method || primary.method,
      reference: primary.reference,
      payment_channel: primary.payment_channel || batch.payment_channel,
      received_by_name: primary.received_by_name,
      received_by_role: primary.received_by_role,
      disclaimer: batch.disclaimer || primary.disclaimer,
    },
    { title: 'COMBINED INVOICE', subtitle: 'Multi-bill checkout' },
  )
  doc.save(`CarePilot-Combined-${primary.payment_number || primary.id}.pdf`)
}

/** Download complete care report PDF (symptoms, visits, medicines, labs, payments). */
export async function downloadCareReportPdf(report) {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const p = report?.patient || {}
  const progress = report?.care_progress
  const logoDataUrl = await loadCarePilotLogoDataUrl()

  await drawInvoiceHeader(doc, {
    title: 'CARE REPORT',
    subtitle: 'Patient journey summary',
    receiptNo: p.patient_code || p.id,
    paidAt: report?.generated_at,
    logoDataUrl,
  })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(60)
  let y = 52
  y = addWrapped(
    doc,
    `${p.full_name || 'Patient'} (${p.patient_code || '-'})`,
    14,
    y,
    180,
  )
  y += 4

  if (progress?.label) {
    y = ensureSpace(doc, y, 12)
    doc.setFont('helvetica', 'bold')
    doc.setTextColor(...BRAND.tealDark)
    doc.text(`Journey: ${progress.label} (${progress.percent || 0}%)`, 14, y)
    y += 8
  }

  const section = (title) => {
    y = ensureSpace(doc, y, 16)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(...BRAND.tealDark)
    doc.text(title, 14, y)
    y += 6
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(9)
    doc.setTextColor(30)
  }

  section('1. Care by symptom (grouped)')
  const groups = report?.by_symptoms || []
  if (!groups.length) {
    doc.text('No symptom episodes to group yet.', 14, y)
    y += 6
  } else {
    groups.forEach((g, gi) => {
      y = ensureSpace(doc, y, 24)
      doc.setFont('helvetica', 'bold')
      y = addWrapped(
        doc,
        `Symptom ${gi + 1}: ${g.symptom?.symptoms_text || '-'} (${g.symptom?.created_at || ''})`,
        14,
        y,
        180,
        4.5,
      )
      doc.setFont('helvetica', 'normal')
      if (g.symptom?.duration) {
        y = addWrapped(doc, `Duration: ${g.symptom.duration}`, 18, y, 170, 4.5)
      }
      y = addWrapped(doc, 'Visits for this symptom:', 18, y, 170, 4.5)
      if (!(g.visits || []).length) {
        y = addWrapped(doc, '• None linked yet', 22, y, 165, 4.5)
      }
      for (const v of g.visits || []) {
        y = ensureSpace(doc, y, 12)
        y = addWrapped(
          doc,
          `• ${v.appointment_number} · ${v.scheduled_at} · ${v.status} · ${v.doctor_name || ''}`,
          22,
          y,
          165,
          4.5,
        )
      }
      y = addWrapped(doc, 'Medicines allotted:', 18, y, 170, 4.5)
      if (!(g.medicines || []).length) {
        y = addWrapped(doc, '• None yet', 22, y, 165, 4.5)
      }
      for (const rx of g.medicines || []) {
        y = ensureSpace(doc, y, 14)
        y = addWrapped(doc, `• ${rx.prescription_number} (${rx.status})`, 22, y, 165, 4.5)
        for (const it of rx.items || []) {
          y = addWrapped(
            doc,
            `  - ${it.medicine_name}: ${it.dosage}, ${it.frequency}, ${it.duration}`,
            24,
            y,
            160,
            4.5,
          )
        }
      }
      y += 4
    })
  }

  const ungrouped = report?.ungrouped
  if (ungrouped && ((ungrouped.visits || []).length || (ungrouped.medicines || []).length)) {
    section('1b. Other visits / medicines')
    for (const v of ungrouped.visits || []) {
      y = ensureSpace(doc, y, 10)
      y = addWrapped(doc, `Visit ${v.appointment_number} · ${v.scheduled_at}`, 14, y, 180, 4.5)
    }
    for (const rx of ungrouped.medicines || []) {
      y = ensureSpace(doc, y, 10)
      y = addWrapped(doc, `Rx ${rx.prescription_number} · ${rx.status}`, 14, y, 180, 4.5)
    }
  }

  section('2. All symptoms (flat)')
  const symptoms = report?.symptoms || []
  if (!symptoms.length) {
    doc.text('No symptom forms on file.', 14, y)
    y += 6
  } else {
    for (const s of symptoms) {
      y = ensureSpace(doc, y, 18)
      y = addWrapped(
        doc,
        `${s.created_at || ''} · ${s.chief_complaint || s.symptoms_text || '-'}`,
        14,
        y,
        180,
        4.5,
      )
      y += 3
    }
  }

  section('3. All visits')
  const visits = report?.visits || []
  if (!visits.length) {
    doc.text('No visits on file.', 14, y)
    y += 6
  } else {
    for (const v of visits) {
      y = ensureSpace(doc, y, 20)
      y = addWrapped(
        doc,
        `${v.appointment_number} · ${v.scheduled_at} · ${v.status} · ${v.doctor_name || ''}`,
        14,
        y,
        180,
        4.5,
      )
      if (v.discussion_summary) {
        y = addWrapped(doc, `Notes: ${v.discussion_summary}`, 18, y, 170, 4.5)
      }
      y += 3
    }
  }

  section('4. All medicines')
  const meds = report?.medicines || []
  if (!meds.length) {
    doc.text('No prescriptions on file.', 14, y)
    y += 6
  } else {
    for (const rx of meds) {
      y = ensureSpace(doc, y, 22)
      y = addWrapped(
        doc,
        `${rx.prescription_number} · ${rx.status} · ${rx.source || 'structured'} · ${rx.created_at}`,
        14,
        y,
        180,
        4.5,
      )
      for (const it of rx.items || []) {
        y = ensureSpace(doc, y, 10)
        y = addWrapped(
          doc,
          `• ${it.medicine_name} - ${it.dosage}, ${it.frequency}, ${it.duration} (qty ${it.quantity})`,
          18,
          y,
          170,
          4.5,
        )
      }
      y += 3
    }
  }

  section('5. Lab reports')
  const labs = report?.lab_reports || []
  if (!labs.length) {
    doc.text('No lab reports on file.', 14, y)
    y += 6
  } else {
    for (const lab of labs) {
      y = ensureSpace(doc, y, 16)
      y = addWrapped(doc, `${lab.created_at} · ${lab.title} (${lab.status})`, 14, y, 180, 4.5)
      if (lab.summary_text) y = addWrapped(doc, lab.summary_text, 18, y, 170, 4.5)
      y += 3
    }
  }

  section('6. Payments')
  const pays = report?.payments || []
  if (!pays.length) {
    doc.text('No payments on file.', 14, y)
    y += 6
  } else {
    for (const pay of pays) {
      y = ensureSpace(doc, y, 10)
      y = addWrapped(
        doc,
        `${pay.payment_number || pay.id} · ${pay.status} · ${formatINRPdfText(pay.amount || 0)} · ${pay.bill_type || ''}`,
        14,
        y,
        180,
        4.5,
      )
      y += 2
    }
  }

  drawPageFooter(doc, report?.disclaimer)
  doc.save(`CarePilot-CareReport-${p.patient_code || p.id || 'patient'}.pdf`)
}

/** Build printable receipt object from payment(s) for on-screen preview. */
export function receiptPreviewFromPayment(payment) {
  const lineItems = buildLineItemsFromPayment(payment)
  const total =
    payment.batch_total != null
      ? Number(payment.batch_total)
      : lineItems.reduce((s, i) => s + Number(i.amount || 0), 0)
  return { lineItems, total, isCombined: lineItems.length > 1 }
}

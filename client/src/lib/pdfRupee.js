import { formatINRNumber } from './currency.js'

/** Render ₹ via canvas (jsPDF Helvetica cannot draw U+20B9). */
async function loadRupeeGlyphDataUrl(sizePx = 28, color = '#0f172a') {
  const cacheKey = `${sizePx}-${color}`
  if (!loadRupeeGlyphDataUrl.cache) loadRupeeGlyphDataUrl.cache = new Map()
  if (loadRupeeGlyphDataUrl.cache.has(cacheKey)) {
    return loadRupeeGlyphDataUrl.cache.get(cacheKey)
  }
  const canvas = document.createElement('canvas')
  canvas.width = sizePx
  canvas.height = sizePx
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.clearRect(0, 0, sizePx, sizePx)
  ctx.font = `600 ${Math.round(sizePx * 0.78)}px "Segoe UI", Arial, sans-serif`
  ctx.fillStyle = color
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'center'
  ctx.fillText('₹', sizePx / 2, sizePx / 2 + 1)
  const dataUrl = canvas.toDataURL('image/png')
  loadRupeeGlyphDataUrl.cache.set(cacheKey, dataUrl)
  return dataUrl
}

/**
 * Draw amount with Indian grouping and a real ₹ symbol in jsPDF.
 * @param {import('jspdf').jsPDF} doc
 */
export async function drawPdfINR(doc, x, y, amount, { align = 'right', fontSize = 8.5, color = [15, 23, 42] } = {}) {
  const num = formatINRNumber(amount)
  const hex =
    color[0] === 255 && color[1] === 255 && color[2] === 255
      ? '#ffffff'
      : '#0f172a'
  const glyph = await loadRupeeGlyphDataUrl(Math.max(22, Math.round(fontSize * 3.2)), hex)
  const symMm = Math.max(3.2, fontSize * 0.38)
  const gapMm = 0.8

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(fontSize)
  doc.setTextColor(...color)

  const numW = doc.getTextWidth(num)
  const totalW = symMm + gapMm + numW

  let numX = x
  let symX = x - numW - gapMm - symMm

  if (align === 'right') {
    numX = x
    symX = x - numW - gapMm - symMm
    doc.text(num, numX, y, { align: 'right' })
  } else if (align === 'left') {
    symX = x
    numX = x + symMm + gapMm
    doc.text(num, numX, y)
  } else {
    const startX = x - totalW / 2
    symX = startX
    numX = startX + symMm + gapMm
    doc.text(num, numX, y)
  }

  if (glyph) {
    doc.addImage(glyph, 'PNG', symX, y - symMm + 0.6, symMm, symMm)
  } else {
    doc.text('Rs.', symX, y)
  }
}

/** Full string with rupee for non-PDF contexts that need plain text. */
export function formatINRPdfText(amount) {
  return `₹${formatINRNumber(amount)}`
}

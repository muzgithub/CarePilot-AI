import fs from 'fs/promises'

/** True when text is a placeholder from failed OCR, not real document content. */
export function isFailedOcrText(text) {
  const t = String(text || '').trim()
  if (!t) return true
  if (/Automatic OCR needs GEMINI_API_KEY/i.test(t)) return true
  if (/Clinic staff should review the image manually/i.test(t)) return true
  if (/Could not fully extract without Gemini/i.test(t)) return true
  if (/Unable to process the scanned prescription/i.test(t)) return true
  if (/^Image uploaded \(/i.test(t) && t.length < 280) return true
  return false
}

/**
 * Local image OCR via Tesseract (works without Gemini quota).
 * @returns {Promise<string|null>}
 */
export async function ocrImageLocal(filePath) {
  try {
    await fs.access(filePath)
    const { createWorker } = await import('tesseract.js')
    const worker = await createWorker('eng')
    try {
      const { data } = await worker.recognize(filePath)
      const text = String(data?.text || '').replace(/\s+/g, ' ').trim()
      return text.length >= 8 ? text : null
    } finally {
      await worker.terminate()
    }
  } catch (err) {
    console.warn('[local-ocr] tesseract failed:', err?.message || err)
    return null
  }
}

/**
 * Better PDF text extraction than regex-only parsing.
 * @returns {Promise<string|null>}
 */
export async function extractPdfTextLocal(filePath) {
  try {
    const buf = await fs.readFile(filePath)
    const pdfParse = (await import('pdf-parse')).default
    const data = await pdfParse(buf)
    const text = String(data?.text || '').replace(/\s+/g, ' ').trim()
    return text.length >= 8 ? text : null
  } catch (err) {
    console.warn('[local-ocr] pdf-parse failed:', err?.message || err)
    return null
  }
}

/** Load CarePilot favicon.svg as PNG data URL for PDF invoices. */
let cachedLogo = null

export async function loadCarePilotLogoDataUrl(size = 256) {
  if (cachedLogo) return cachedLogo
  try {
    const res = await fetch('/favicon.svg')
    if (!res.ok) return null
    const svgText = await res.text()
    const svgBlob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' })
    const url = URL.createObjectURL(svgBlob)
    const img = new Image()
    await new Promise((resolve, reject) => {
      img.onload = resolve
      img.onerror = reject
      img.src = url
    })
    const canvas = document.createElement('canvas')
    canvas.width = size
    canvas.height = size
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0, size, size)
    URL.revokeObjectURL(url)
    cachedLogo = canvas.toDataURL('image/png')
    return cachedLogo
  } catch {
    return null
  }
}

export function clearLogoCache() {
  cachedLogo = null
}

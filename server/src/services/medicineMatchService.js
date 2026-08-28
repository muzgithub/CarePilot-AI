import { PharmacyMedicine } from '../models/PharmacyMedicine.js'

function normalizeName(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function scoreMatch(ocrName, catalogLabel) {
  const a = normalizeName(ocrName)
  const b = normalizeName(catalogLabel)
  if (!a || !b) return 0
  if (a === b) return 100
  if (a.includes(b) || b.includes(a)) return 85
  const aWords = a.split(' ').filter((w) => w.length > 2)
  const bWords = b.split(' ').filter((w) => w.length > 2)
  let overlap = 0
  for (const w of aWords) {
    if (bWords.some((x) => x.includes(w) || w.includes(x))) overlap += 1
  }
  return overlap * 18
}

/**
 * Split OCR medicine lines into pharmacy-available vs unavailable.
 */
export async function matchMedicinesToInventory(rawItems = []) {
  const catalog = await PharmacyMedicine.find({ is_active: true }).select(
    'name strength form stock_qty reorder_level',
  )

  const items = []
  const unavailable_items = []

  for (const row of rawItems) {
    const name = String(row.medicine_name || row.name || '').trim()
    if (!name) continue

    let best = null
    let bestScore = 0
    for (const med of catalog) {
      const label = [med.name, med.strength, med.form].filter(Boolean).join(' ')
      const score = scoreMatch(name, label)
      if (score > bestScore) {
        bestScore = score
        best = med
      }
    }

    const base = {
      medicine_name: name,
      dosage: String(row.dosage || 'As written').slice(0, 80),
      frequency: String(row.frequency || 'As written').slice(0, 80),
      duration: String(row.duration || 'As written').slice(0, 80),
      instructions: row.instructions ? String(row.instructions).slice(0, 400) : null,
      quantity: Math.max(1, Math.min(999, Number(row.quantity) || 1)),
      sort_order: items.length + unavailable_items.length,
    }

    if (best && bestScore >= 45) {
      items.push({
        ...base,
        medicine_id: best._id,
        medicine_name: best.name,
        in_pharmacy: true,
        in_stock: (best.stock_qty || 0) > 0,
        stock_qty: best.stock_qty || 0,
        match_score: bestScore,
      })
    } else {
      unavailable_items.push({
        ...base,
        medicine_id: null,
        in_pharmacy: false,
        in_stock: false,
        reason:
          best && bestScore >= 25
            ? 'Not matched confidently in pharmacy inventory'
            : 'Not in pharmacy inventory',
        suggested_match: best && bestScore >= 25 ? best.name : null,
      })
    }
  }

  return { items, unavailable_items }
}

export const CURRENCY_CODE = 'INR'
export const CURRENCY_SYMBOL = '₹'

/** Indian-grouped number without currency glyph (for PDF amount columns). */
export function formatINRNumber(amount, { decimals = 2 } = {}) {
  const value = Number(amount)
  if (!Number.isFinite(value)) return '0.00'
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value)
}

/** Plain-text INR with rupee symbol — use in UI. */
export function formatINR(amount, { decimals = 2, compact = false } = {}) {
  const value = Number(amount)
  if (!Number.isFinite(value)) return `${CURRENCY_SYMBOL}0.00`

  if (compact && Math.abs(value) >= 100000) {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
      notation: 'compact',
      maximumFractionDigits: 1,
    }).format(value)
  }

  return `${CURRENCY_SYMBOL}${formatINRNumber(value, { decimals })}`
}

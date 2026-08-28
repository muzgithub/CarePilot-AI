/** Pure slot builder — used by appointmentService and unit tests. */

function pad(n) {
  return String(n).padStart(2, '0')
}

export function slotKeyFromDate(date, cursor) {
  return `${date} ${pad(cursor.getHours())}:${pad(cursor.getMinutes())}`
}

/**
 * @param {object} opts
 * @param {string} opts.date YYYY-MM-DD
 * @param {string} opts.startTime HH:mm
 * @param {string} opts.endTime HH:mm
 * @param {number} [opts.slotMinutes]
 * @param {Date} [opts.now]
 * @param {Set<string>} [opts.bookedKeys]
 */
export function buildTimeSlots({
  date,
  startTime,
  endTime,
  slotMinutes = 30,
  now = new Date(),
  bookedKeys = new Set(),
}) {
  const start = String(startTime).slice(0, 5)
  const end = String(endTime).slice(0, 5)
  let cursor = new Date(`${date}T${start}:00`)
  const endAt = new Date(`${date}T${end}:00`)
  const slots = []

  while (cursor < endAt) {
    const slotEnd = new Date(cursor.getTime() + slotMinutes * 60 * 1000)
    if (slotEnd > endAt) break
    const key = slotKeyFromDate(date, cursor)
    let available = true
    let reason = null
    if (cursor < now) {
      available = false
      reason = 'past'
    } else if (bookedKeys.has(key)) {
      available = false
      reason = 'booked'
    }
    slots.push({
      start: `${key}:00`,
      end: `${date} ${pad(slotEnd.getHours())}:${pad(slotEnd.getMinutes())}:00`,
      label: cursor.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
      available,
      reason,
    })
    cursor = slotEnd
  }

  return slots
}

export function pickAvailableSlot(slots, scheduledAtKey) {
  return (slots || []).find((s) => s.start.slice(0, 16) === scheduledAtKey && s.available) || null
}

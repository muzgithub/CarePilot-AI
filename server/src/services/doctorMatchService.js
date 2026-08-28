import { Doctor } from '../models/Doctor.js'

/**
 * Doctors for a recommended department only — never falls back to the full roster.
 * Match is case-insensitive on department; specialization may also match the department name.
 */
export async function findDoctorsForDepartment(department, { limit = 20 } = {}) {
  const dept = String(department || '').trim()
  if (!dept) {
    return { doctors: [], match_mode: 'none', empty_reason: 'no_department' }
  }

  const escaped = dept.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const doctors = await Doctor.find({
    is_active: true,
    user_id: { $ne: null },
    $or: [
      { department: new RegExp(`^${escaped}$`, 'i') },
      { specialization: new RegExp(`^${escaped}$`, 'i') },
      { specialization: new RegExp(escaped, 'i') },
    ],
  })
    .sort({ full_name: 1 })
    .limit(Math.min(50, Math.max(1, Number(limit) || 20)))

  // Keep only doctors whose department matches (preferred), or specialization clearly maps to it.
  // Drop unrelated roster hits from loose specialization regex.
  const filtered = doctors.filter((d) => {
    const dDept = String(d.department || '').toLowerCase()
    const dSpec = String(d.specialization || '').toLowerCase()
    const target = dept.toLowerCase()
    if (dDept === target) return true
    if (dSpec === target) return true
    if (dSpec.includes(target) || target.includes(dSpec)) return true
    return false
  })

  filtered.sort((a, b) => {
    const aExact = String(a.department || '').toLowerCase() === dept.toLowerCase() ? 0 : 1
    const bExact = String(b.department || '').toLowerCase() === dept.toLowerCase() ? 0 : 1
    if (aExact !== bExact) return aExact - bExact
    return String(a.full_name || '').localeCompare(String(b.full_name || ''))
  })

  if (!filtered.length) {
    return {
      doctors: [],
      match_mode: 'department_only',
      empty_reason: 'no_doctors_in_department',
    }
  }

  return {
    doctors: filtered.slice(0, Math.min(20, Number(limit) || 20)),
    match_mode: 'department_only',
    empty_reason: null,
  }
}

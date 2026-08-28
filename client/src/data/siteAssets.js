/** Site imagery - transparent local SVG illustrations (no photo backgrounds). */
export const SITE_IMAGES = {
  hero: { local: '/images/hero.svg' },
  heroBanner: { local: '/images/hero-banner.svg' },
  hospitalLobby: { local: '/images/hospital-lobby.svg' },
  doctorTeam: { local: '/images/doctors.svg' },
  patientCare: { local: '/images/patient-care.svg' },
  pharmacy: { local: '/images/pharmacy.svg' },
  labTech: { local: '/images/lab.svg' },
  authSide: { local: '/images/auth-medical.svg' },
}

export function imageSrc(key) {
  const img = SITE_IMAGES[key]
  return img?.local || '/images/hero.svg'
}

export function imageFallback(key) {
  return imageSrc(key)
}

export const FEATURE_ICONS = {
  ai: '🤖',
  calendar: '📅',
  rx: '💊',
  secure: '🔒',
  multilingual: '🌐',
  journey: '🛤️',
}

export const AUTH_HIGHLIGHTS = [
  { icon: '🏥', title: 'Unified ERP', text: 'Patients, visits, pharmacy and billing together' },
  { icon: '📅', title: 'Smart scheduling', text: 'Book, queue, and complete visits online' },
  { icon: '🤖', title: 'AI care routing', text: 'Symptoms to the right specialist faster' },
  { icon: '🔒', title: 'Secure access', text: 'Role-based portal for every team member' },
]

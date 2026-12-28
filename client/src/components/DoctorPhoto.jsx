import { useState } from 'react'
import { apiAssetUrl } from '../api/client'

function initialsOf(name) {
  return String(name || '')
    .replace(/^dr\.?\s+/i, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('')
}

/** Doctor portrait with an initials fallback when no photo is uploaded. */
export default function DoctorPhoto({ src, name, className = '' }) {
  const url = src?.startsWith('data:') ? src : apiAssetUrl(src)
  const [failed, setFailed] = useState('')

  if (url && failed !== url) {
    return (
      <img
        src={url}
        alt={name || 'Doctor'}
        className={`cp-doctor-photo ${className}`.trim()}
        loading="lazy"
        onError={() => setFailed(url)}
      />
    )
  }

  return (
    <span className={`cp-doctor-photo cp-doctor-photo-fallback ${className}`.trim()} aria-hidden="true">
      {initialsOf(name) || '?'}
    </span>
  )
}

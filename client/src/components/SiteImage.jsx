import { useState } from 'react'

/** Image with local fallback when CDN / remote URLs fail. */
export default function SiteImage({ src, fallback, alt = '', className = '', loading = 'lazy' }) {
  const [current, setCurrent] = useState(src || fallback)

  return (
    <img
      src={current}
      alt={alt}
      className={className}
      loading={loading}
      onError={() => {
        if (fallback && current !== fallback) setCurrent(fallback)
      }}
    />
  )
}

export function siteImageUrl(key, images) {
  const entry = images[key]
  if (!entry) return ''
  if (typeof entry === 'string') return entry
  return entry.primary || entry.local || ''
}

export function siteImageFallback(key, images) {
  const entry = images[key]
  if (!entry || typeof entry === 'string') return `/images/${key}.svg`
  return entry.fallback || entry.local || `/images/${key}.svg`
}

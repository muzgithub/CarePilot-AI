import { SiteContent } from '../models/SiteContent.js'
import { getHospitalSiteContent } from '../data/hospitalSiteI18n.js'
import { cacheDelete, cacheGet, cacheSet } from '../utils/memoryCache.js'

export async function getPublicSiteContent(lang = 'en') {
  const code = ['en', 'hi', 'ta'].includes(lang) ? lang : 'en'
  const cacheKey = `site:${code}`
  const cached = cacheGet(cacheKey)
  if (cached) return cached

  const doc = await SiteContent.findOne({ lang: code }).lean()
  const payload = doc?.content
    ? { lang: code, content: doc.content, source: 'cms', updated_at: doc.updated_at }
    : { lang: code, content: getHospitalSiteContent(code), source: 'default' }
  return cacheSet(cacheKey, payload, 60000)
}

export async function upsertSiteContent(actor, lang, content) {
  if (actor.role !== 'admin') {
    const err = new Error('Forbidden')
    err.status = 403
    throw err
  }

  const code = ['en', 'hi', 'ta'].includes(lang) ? lang : 'en'
  if (!content || typeof content !== 'object') {
    const err = new Error('Content body required')
    err.status = 422
    throw err
  }

  const doc = await SiteContent.findOneAndUpdate(
    { lang: code },
    { lang: code, content, updated_by: actor._id },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )

  cacheDelete(`site:${code}`)
  return { lang: doc.lang, content: doc.content, updated_at: doc.updated_at }
}

export async function seedSiteContentFromDefaults() {
  for (const lang of ['en', 'hi', 'ta']) {
    const existing = await SiteContent.findOne({ lang })
    if (existing) continue
    await SiteContent.create({ lang, content: getHospitalSiteContent(lang) })
  }
}

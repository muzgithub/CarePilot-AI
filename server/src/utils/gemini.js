import { env } from '../config/env.js'

export function isGeminiConfigured() {
  const key = env.geminiApiKey || ''
  return key !== '' && key !== 'your-gemini-api-key'
}

/**
 * Ask Gemini for a JSON object. Returns decoded object or null on any failure.
 */
export async function generateJson(prompt) {
  if (!isGeminiConfigured()) {
    console.debug('[gemini] not_configured')
    return null
  }

  const model = env.geminiModel || 'gemini-2.0-flash'
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`

  try {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.2,
          responseMimeType: 'application/json',
        },
      }),
    })

    if (!res.ok) {
      const body = await res.text()
      console.debug(`[gemini] http_${res.status}`, body.slice(0, 300))
      return null
    }

    const decoded = await res.json()
    const text = decoded?.candidates?.[0]?.content?.parts?.[0]?.text
    if (!text || !String(text).trim()) {
      console.debug('[gemini] empty_candidate')
      return null
    }

    const json = JSON.parse(text)
    if (!json || typeof json !== 'object') {
      console.debug('[gemini] invalid_json')
      return null
    }
    return json
  } catch (err) {
    console.debug('[gemini] error', err?.message || err)
    return null
  }
}

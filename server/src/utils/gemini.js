import { env } from '../config/env.js'
import {
  generateGroqAssistantReply,
  generateGroqJsonWithMeta,
  generateGroqText,
  isGroqConfigured,
} from './groq.js'

export function isGeminiConfigured() {
  const key = env.geminiApiKey || ''
  return key !== '' && key !== 'your-gemini-api-key'
}

/** True when Gemini and/or Groq API key is set. */
export function isLlmConfigured() {
  return isGeminiConfigured() || isGroqConfigured()
}

export { isGroqConfigured }

function modelCandidates() {
  const primary = env.geminiModel || 'gemini-3.6-flash'
  const extras = [
    'gemini-3.6-flash',
    'gemini-flash-latest',
  ]
  return [...new Set([primary, ...extras])]
}

async function callGemini(prompt, generationConfig = {}) {
  if (!isGeminiConfigured()) {
    return { ok: false, text: null, error: 'not_configured', status: 0 }
  }

  let lastError = 'unknown'
  let lastStatus = 0

  for (const model of modelCandidates()) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig,
        }),
      })

      if (!res.ok) {
        const body = await res.text()
        lastStatus = res.status
        lastError = `http_${res.status}:${body.slice(0, 240)}`
        console.warn(`[gemini] ${model} http_${res.status}`, body.slice(0, 300))
        // Quota / rate limit / model unavailable — try next model
        if ([400, 404, 429, 503].includes(res.status)) continue
        return { ok: false, text: null, error: lastError, status: res.status, model }
      }

      const decoded = await res.json()
      const text = decoded?.candidates?.[0]?.content?.parts?.[0]?.text
      if (!text || !String(text).trim()) {
        lastError = 'empty_candidate'
        console.warn(`[gemini] ${model} empty_candidate`)
        continue
      }
      return { ok: true, text: String(text).trim(), error: null, status: 200, model }
    } catch (err) {
      lastError = err?.message || String(err)
      console.warn('[gemini] error', lastError)
    }
  }

  return { ok: false, text: null, error: lastError, status: lastStatus }
}

function extractJsonObject(text) {
  if (!text) return null
  try {
    const direct = JSON.parse(text)
    if (direct && typeof direct === 'object') return direct
  } catch {
    /* try fence / slice */
  }
  const fenced = String(text).match(/```(?:json)?\s*([\s\S]*?)```/i)
  if (fenced?.[1]) {
    try {
      const parsed = JSON.parse(fenced[1].trim())
      if (parsed && typeof parsed === 'object') return parsed
    } catch {
      /* continue */
    }
  }
  const start = String(text).indexOf('{')
  const end = String(text).lastIndexOf('}')
  if (start >= 0 && end > start) {
    try {
      const parsed = JSON.parse(String(text).slice(start, end + 1))
      if (parsed && typeof parsed === 'object') return parsed
    } catch {
      /* continue */
    }
  }
  return null
}

/**
 * Ask Gemini for a JSON object with model/error metadata.
 */
export async function generateJsonWithMeta(prompt) {
  if (isGeminiConfigured()) {
    const jsonMime = await callGemini(prompt, {
      temperature: 0.2,
      responseMimeType: 'application/json',
      maxOutputTokens: 2048,
    })
    if (jsonMime.ok) {
      const parsed = extractJsonObject(jsonMime.text)
      if (parsed) return { data: parsed, error: null, model: jsonMime.model, provider: 'gemini' }
    }

    const textMode = await callGemini(
      `${prompt}\n\nReturn ONLY a valid JSON object. No markdown fences.`,
      { temperature: 0.2, maxOutputTokens: 2048 },
    )
    if (textMode.ok) {
      const parsed = extractJsonObject(textMode.text)
      if (parsed) return { data: parsed, error: null, model: textMode.model, provider: 'gemini' }
      return { data: null, error: 'invalid_json', model: textMode.model, provider: 'gemini' }
    }
  }

  if (isGroqConfigured()) {
    const groq = await generateGroqJsonWithMeta(prompt)
    if (groq.data) return groq
    if (!isGeminiConfigured()) return groq
  }

  return { data: null, error: isGeminiConfigured() ? 'gemini_failed' : 'not_configured', model: null, provider: null }
}

/**
 * Ask Gemini for a JSON object. Returns decoded object or null on any failure.
 */
export async function generateJson(prompt) {
  const result = await generateJsonWithMeta(prompt)
  if (!result.data && result.error) {
    console.warn('[gemini] generateJson failed:', result.error)
  }
  return result.data
}

/**
 * Ask Gemini for plain text. Returns string or null on any failure.
 */
export async function generateText(prompt, { temperature = 0.3, maxOutputTokens = 1024 } = {}) {
  if (isGeminiConfigured()) {
    const result = await callGemini(prompt, { temperature, maxOutputTokens })
    if (result.ok) return result.text
  }
  if (isGroqConfigured()) {
    return generateGroqText(prompt, { temperature, maxOutputTokens })
  }
  return null
}

/**
 * Chat-oriented call with status metadata (for UI source / quota messaging).
 */
export async function generateAssistantReply(prompt) {
  if (isGeminiConfigured()) {
    const textResult = await callGemini(prompt, {
      temperature: 0.25,
      maxOutputTokens: 4096,
    })
    if (textResult.ok) {
      return { reply: textResult.text, model: textResult.model, error: null, provider: 'gemini' }
    }

    const jsonResult = await callGemini(
      `${prompt}\n\nRespond with JSON only: {"reply":"..."}`,
      {
        temperature: 0.2,
        responseMimeType: 'application/json',
        maxOutputTokens: 4096,
      },
    )
    if (jsonResult.ok) {
      try {
        const parsed = JSON.parse(jsonResult.text)
        if (parsed?.reply) {
          return {
            reply: String(parsed.reply).trim(),
            model: jsonResult.model,
            error: null,
            provider: 'gemini',
          }
        }
      } catch {
        /* fall through */
      }
    }
  }

  if (isGroqConfigured()) {
    const groq = await generateGroqAssistantReply(prompt)
    if (groq.reply) return groq
  }

  const err = isGeminiConfigured() ? 'gemini_failed' : isGroqConfigured() ? 'groq_failed' : 'not_configured'
  return { reply: null, model: null, error: err, provider: null }
}

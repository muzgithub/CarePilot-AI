import { env } from '../config/env.js'
import {
  combineSignals,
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

const MODEL_COOLDOWN_MS = 2 * 60 * 1000
const modelCooldownUntil = new Map()
const noThinkingConfig = new Set()
let preferredModel = null

function isCoolingDown(model) {
  return (modelCooldownUntil.get(model) || 0) > Date.now()
}

function orderedModels() {
  const all = modelCandidates()
  const ordered = preferredModel && all.includes(preferredModel)
    ? [preferredModel, ...all.filter((m) => m !== preferredModel)]
    : all
  const healthy = ordered.filter((m) => !isCoolingDown(m))
  return healthy.length ? healthy : ordered
}

function geminiAvailable() {
  return isGeminiConfigured() && modelCandidates().some((m) => !isCoolingDown(m))
}

function lowThinkingConfig(model) {
  if (noThinkingConfig.has(model)) return null
  if (/gemini-2\.5-flash/.test(model)) return { thinkingBudget: 0 }
  if (/gemini-3|flash-latest/.test(model)) return { thinkingLevel: 'low' }
  return null
}

async function callGemini(prompt, generationConfig = {}, { timeoutMs = 20000, signal = null, fast = false } = {}) {
  if (!isGeminiConfigured()) {
    return { ok: false, text: null, error: 'not_configured', status: 0 }
  }

  let lastError = 'unknown'
  let lastStatus = 0

  for (const model of orderedModels()) {
    if (signal?.aborted) return { ok: false, text: null, error: 'aborted', status: 0 }
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(env.geminiApiKey)}`
    const thinking = fast ? lowThinkingConfig(model) : null
    const config = thinking ? { ...generationConfig, thinkingConfig: thinking } : generationConfig
    const timeout = AbortSignal.timeout(timeoutMs)
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: config,
        }),
        signal: combineSignals(signal, timeout),
      })

      if (!res.ok) {
        const body = await res.text()
        lastStatus = res.status
        lastError = `http_${res.status}:${body.slice(0, 240)}`
        if (thinking && res.status === 400 && /thinking/i.test(body)) {
          noThinkingConfig.add(model)
          return callGemini(prompt, generationConfig, { timeoutMs, signal, fast })
        }
        console.warn(`[gemini] ${model} http_${res.status}`, body.slice(0, 300))
        // Quota / rate limit / model unavailable — try next model
        if ([400, 404, 429, 500, 503].includes(res.status)) {
          if (res.status !== 400) modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS)
          continue
        }
        return { ok: false, text: null, error: lastError, status: res.status, model }
      }

      const decoded = await res.json()
      const parts = decoded?.candidates?.[0]?.content?.parts || []
      const text = parts
        .filter((p) => p?.text && !p.thought)
        .map((p) => p.text)
        .join('')
      if (!text || !String(text).trim()) {
        lastError = 'empty_candidate'
        console.warn(`[gemini] ${model} empty_candidate`)
        continue
      }
      preferredModel = model
      modelCooldownUntil.delete(model)
      return { ok: true, text: String(text).trim(), error: null, status: 200, model }
    } catch (err) {
      if (signal?.aborted) return { ok: false, text: null, error: 'aborted', status: 0 }
      lastError = timeout.aborted ? 'timeout' : err?.message || String(err)
      modelCooldownUntil.set(model, Date.now() + MODEL_COOLDOWN_MS)
      console.warn(`[gemini] ${model} error`, lastError)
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
const CHAT_HEDGE_DELAY_MS = 1200
const CHAT_BUDGET_MS = 12000
let geminiSlowUntil = 0

async function geminiChatReply(prompt, signal) {
  const result = await callGemini(
    prompt,
    { temperature: 0.25, maxOutputTokens: 1536 },
    { timeoutMs: 7000, signal, fast: true },
  )
  if (result.ok) return { reply: result.text, model: result.model, error: null, provider: 'gemini' }
  return { reply: null, model: null, error: result.error || 'gemini_failed', provider: null }
}

export async function generateAssistantReply(prompt) {
  const useGemini = isGeminiConfigured()
  const useGroq = isGroqConfigured()
  if (!useGemini && !useGroq) {
    return { reply: null, model: null, error: 'not_configured', provider: null }
  }

  const controller = new AbortController()
  const budget = setTimeout(() => controller.abort(), CHAT_BUDGET_MS)

  try {
    if (!useGroq) return await geminiChatReply(prompt, controller.signal)
    if (!useGemini) return await generateGroqAssistantReply(prompt, { signal: controller.signal })

    // Race the providers: give Gemini a short head start, then let Groq compete.
    return await new Promise((resolve) => {
      let pending = 0
      let settled = false
      let groqStarted = false
      let geminiStarted = false
      let lastError = 'gemini_failed'
      let hedgeTimer = null

      const finish = (value) => {
        if (settled) return
        settled = true
        clearTimeout(hedgeTimer)
        resolve(value)
      }

      const track = (promise, provider) => {
        pending += 1
        promise
          .catch((err) => ({ reply: null, error: err?.message || String(err) }))
          .then((result) => {
            pending -= 1
            if (settled) return
            if (result?.reply) {
              if (provider === 'groq' && geminiStarted) geminiSlowUntil = Date.now() + 60 * 1000
              if (provider === 'gemini') geminiSlowUntil = 0
              finish(result)
              return
            }
            if (result?.error && result.error !== 'aborted') lastError = result.error
            if (!groqStarted) startGroq()
            else if (!geminiStarted) startGemini()
            if (pending === 0) finish({ reply: null, model: null, error: lastError, provider: null })
          })
      }

      const startGemini = () => {
        if (geminiStarted) return
        geminiStarted = true
        track(geminiChatReply(prompt, controller.signal), 'gemini')
      }
      const startGroq = () => {
        if (groqStarted) return
        groqStarted = true
        track(generateGroqAssistantReply(prompt, { signal: controller.signal }), 'groq')
      }

      controller.signal.addEventListener(
        'abort',
        () => finish({ reply: null, model: null, error: lastError === 'gemini_failed' ? 'timeout' : lastError, provider: null }),
        { once: true },
      )

      if (!geminiAvailable() || geminiSlowUntil > Date.now()) {
        startGroq()
      } else {
        startGemini()
        hedgeTimer = setTimeout(startGroq, CHAT_HEDGE_DELAY_MS)
      }
    })
  } finally {
    clearTimeout(budget)
    controller.abort()
  }
}

import { env } from '../config/env.js'
import fs from 'fs/promises'

export function isGroqConfigured() {
  const key = env.groqApiKey || ''
  return key !== '' && key !== 'your-groq-api-key'
}

function modelCandidates() {
  const primary = env.groqModel || 'openai/gpt-oss-20b'
  const extras = [
    'openai/gpt-oss-20b',
    'openai/gpt-oss-120b',
    'allam-2-7b',
    'qwen/qwen3.8-27b',
  ]
  return [...new Set([primary, ...extras])]
}

function visionModelCandidates() {
  const primary = env.groqVisionModel || 'qwen/qwen3.8-27b'
  const extras = ['qwen/qwen3.8-27b', 'qwen/qwen3.6-27b']
  return [...new Set([primary, ...extras])]
}

/**
 * Groq vision OCR — image/PDF as base64 data URL.
 * @returns {Promise<{ text: string, model: string }|null>}
 */
export async function callGroqVision(filePath, mimeType, prompt) {
  if (!isGroqConfigured()) return null

  let buf
  try {
    buf = await fs.readFile(filePath)
  } catch {
    return null
  }

  const mime = mimeType || 'image/jpeg'
  const dataUrl = `data:${mime};base64,${buf.toString('base64')}`

  for (const model of visionModelCandidates()) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.groqApiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            {
              role: 'user',
              content: [
                { type: 'text', text: prompt },
                { type: 'image_url', image_url: { url: dataUrl } },
              ],
            },
          ],
          temperature: 0.1,
          max_tokens: 2048,
        }),
      })

      if (!res.ok) {
        const body = await res.text()
        console.warn(`[groq-vision] ${model} http_${res.status}`, body.slice(0, 200))
        if ([400, 404, 422, 429, 503].includes(res.status)) continue
        continue
      }

      const decoded = await res.json()
      const text = decoded?.choices?.[0]?.message?.content
      if (text && String(text).trim()) {
        return { text: String(text).trim(), model }
      }
    } catch (err) {
      console.warn('[groq-vision] error', err?.message || err)
    }
  }

  return null
}

/**
 * @returns {Promise<{ ok: boolean, text: string|null, error: string|null, status: number, model?: string }>}
 */
export function combineSignals(parent, timeout) {
  if (!parent) return timeout
  if (typeof AbortSignal.any === 'function') return AbortSignal.any([parent, timeout])
  const controller = new AbortController()
  const abort = () => controller.abort()
  if (parent.aborted || timeout.aborted) abort()
  parent.addEventListener('abort', abort, { once: true })
  timeout.addEventListener('abort', abort, { once: true })
  return controller.signal
}

const groqCooldownUntil = new Map()
const noReasoningEffort = new Set()
let preferredGroqModel = null

function orderedGroqModels() {
  const all = modelCandidates()
  const ordered = preferredGroqModel && all.includes(preferredGroqModel)
    ? [preferredGroqModel, ...all.filter((m) => m !== preferredGroqModel)]
    : all
  const healthy = ordered.filter((m) => (groqCooldownUntil.get(m) || 0) <= Date.now())
  return healthy.length ? healthy : ordered
}

export async function callGroq(
  prompt,
  { temperature = 0.2, maxOutputTokens = 2048, jsonMode = false, timeoutMs = 20000, signal = null, fast = false } = {},
) {
  if (!isGroqConfigured()) {
    return { ok: false, text: null, error: 'not_configured', status: 0 }
  }

  let lastError = 'unknown'
  let lastStatus = 0

  for (const model of orderedGroqModels()) {
    if (signal?.aborted) return { ok: false, text: null, error: 'aborted', status: 0 }
    const lowReasoning = fast && model.includes('gpt-oss') && !noReasoningEffort.has(model)
    const timeout = AbortSignal.timeout(timeoutMs)
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.groqApiKey}`,
        },
        body: JSON.stringify({
          model,
          messages: [{ role: 'user', content: prompt }],
          temperature,
          max_tokens: maxOutputTokens,
          ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
          ...(lowReasoning ? { reasoning_effort: 'low' } : {}),
        }),
        signal: combineSignals(signal, timeout),
      })

      if (!res.ok) {
        const body = await res.text()
        lastStatus = res.status
        lastError = `http_${res.status}:${body.slice(0, 240)}`
        if (lowReasoning && res.status === 400 && /reasoning/i.test(body)) {
          noReasoningEffort.add(model)
          return callGroq(prompt, { temperature, maxOutputTokens, jsonMode, timeoutMs, signal, fast })
        }
        console.warn(`[groq] ${model} http_${res.status}`, body.slice(0, 300))
        if ([400, 404, 413, 429, 500, 503].includes(res.status)) {
          if (res.status === 429) {
            const wait = Number(body.match(/try again in ([\d.]+)s/i)?.[1])
            groqCooldownUntil.set(model, Date.now() + (wait ? Math.min(60000, wait * 1000 + 500) : 60000))
          } else if (res.status !== 400 && res.status !== 413) groqCooldownUntil.set(model, Date.now() + 60000)
          continue
        }
        return { ok: false, text: null, error: lastError, status: res.status, model }
      }

      const decoded = await res.json()
      const text = decoded?.choices?.[0]?.message?.content
      if (!text || !String(text).trim()) {
        lastError = 'empty_candidate'
        continue
      }
      preferredGroqModel = model
      groqCooldownUntil.delete(model)
      return { ok: true, text: String(text).trim(), error: null, status: 200, model }
    } catch (err) {
      if (signal?.aborted) return { ok: false, text: null, error: 'aborted', status: 0 }
      lastError = timeout.aborted ? 'timeout' : err?.message || String(err)
      groqCooldownUntil.set(model, Date.now() + 60000)
      console.warn(`[groq] ${model} error`, lastError)
    }
  }

  return { ok: false, text: null, error: lastError, status: lastStatus }
}

export async function generateGroqJsonWithMeta(prompt) {
  if (!isGroqConfigured()) {
    return { data: null, error: 'not_configured', model: null, provider: null }
  }

  const jsonMode = await callGroq(`${prompt}\n\nReturn ONLY a valid JSON object.`, {
    temperature: 0.2,
    maxOutputTokens: 2048,
    jsonMode: true,
  })
  if (jsonMode.ok) {
    try {
      const parsed = JSON.parse(jsonMode.text)
      if (parsed && typeof parsed === 'object') {
        return { data: parsed, error: null, model: jsonMode.model, provider: 'groq' }
      }
    } catch {
      /* try text parse */
    }
  }

  const textMode = await callGroq(`${prompt}\n\nReturn ONLY a valid JSON object. No markdown.`, {
    temperature: 0.2,
    maxOutputTokens: 2048,
  })
  if (textMode.ok) {
    try {
      const start = textMode.text.indexOf('{')
      const end = textMode.text.lastIndexOf('}')
      if (start >= 0 && end > start) {
        const parsed = JSON.parse(textMode.text.slice(start, end + 1))
        if (parsed && typeof parsed === 'object') {
          return { data: parsed, error: null, model: textMode.model, provider: 'groq' }
        }
      }
    } catch {
      return { data: null, error: 'invalid_json', model: textMode.model, provider: 'groq' }
    }
  }

  return {
    data: null,
    error: textMode.error || jsonMode.error || 'groq_failed',
    model: null,
    provider: null,
  }
}

export async function generateGroqText(prompt, options = {}) {
  const result = await callGroq(prompt, options)
  return result.ok ? result.text : null
}

export async function generateGroqAssistantReply(prompt, { signal = null } = {}) {
  const result = await callGroq(prompt, {
    temperature: 0.25,
    maxOutputTokens: 1536,
    timeoutMs: 7000,
    signal,
    fast: true,
  })
  if (result.ok) {
    return { reply: result.text, model: result.model, error: null, provider: 'groq' }
  }
  return { reply: null, model: null, error: result.error || 'groq_failed', provider: null }
}

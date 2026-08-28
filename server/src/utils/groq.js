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
export async function callGroq(prompt, { temperature = 0.2, maxOutputTokens = 2048, jsonMode = false } = {}) {
  if (!isGroqConfigured()) {
    return { ok: false, text: null, error: 'not_configured', status: 0 }
  }

  let lastError = 'unknown'
  let lastStatus = 0

  for (const model of modelCandidates()) {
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
        }),
      })

      if (!res.ok) {
        const body = await res.text()
        lastStatus = res.status
        lastError = `http_${res.status}:${body.slice(0, 240)}`
        console.warn(`[groq] ${model} http_${res.status}`, body.slice(0, 300))
        if ([400, 404, 429, 503].includes(res.status)) continue
        return { ok: false, text: null, error: lastError, status: res.status, model }
      }

      const decoded = await res.json()
      const text = decoded?.choices?.[0]?.message?.content
      if (!text || !String(text).trim()) {
        lastError = 'empty_candidate'
        continue
      }
      return { ok: true, text: String(text).trim(), error: null, status: 200, model }
    } catch (err) {
      lastError = err?.message || String(err)
      console.warn('[groq] error', lastError)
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

export async function generateGroqAssistantReply(prompt) {
  const result = await callGroq(prompt, { temperature: 0.25, maxOutputTokens: 4096 })
  if (result.ok) {
    return { reply: result.text, model: result.model, error: null, provider: 'groq' }
  }
  return { reply: null, model: null, error: result.error || 'groq_failed', provider: null }
}

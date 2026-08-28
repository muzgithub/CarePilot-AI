import dotenv from '../server/node_modules/dotenv/lib/main.js'
import path from 'path'
import { fileURLToPath } from 'url'

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '../server/.env') })

import { isGeminiConfigured, isGroqConfigured, isLlmConfigured, generateText, generateJsonWithMeta } from '../server/src/utils/gemini.js'

console.log('LLM configured:', { gemini: isGeminiConfigured(), groq: isGroqConfigured(), any: isLlmConfigured() })
const text = await generateText('Reply with exactly: GEMINI_OK')
console.log('Text test:', text || 'FAILED')
const json = await generateJsonWithMeta(
  'Return JSON only: {"department":"General Medicine","priority":"soon","reason":"smoke test"}',
)
console.log('JSON test:', json.data || json.error, '| model:', json.model || 'none')

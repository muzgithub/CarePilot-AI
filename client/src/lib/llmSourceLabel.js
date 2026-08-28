/** Human-readable label for LLM provider used in AI features. */
export function llmSourceLabel(source) {
  if (source === 'gemini') return 'Gemini'
  if (source === 'groq') return 'Groq'
  if (source === 'rules') return 'Rules engine'
  if (!source || source === 'none') return 'Rules engine'
  return String(source)
}

export function llmSourceBadgeClass(source) {
  if (source === 'gemini') return 'bg-violet-500/15 text-violet-300'
  if (source === 'groq') return 'bg-emerald-500/15 text-emerald-300'
  return 'bg-slate-700 text-slate-300'
}

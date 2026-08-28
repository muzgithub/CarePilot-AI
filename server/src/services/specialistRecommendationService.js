import { DEPARTMENTS, DISCLAIMER } from '../config/constants.js'
import { SpecialistRecommendation } from '../models/SpecialistRecommendation.js'
import { generateJsonWithMeta, isLlmConfigured } from '../utils/gemini.js'
import { findHealthInterview } from './healthInterviewService.js'
import { findLifestyleByInterview } from './lifestyleAnalysisService.js'

const PRIORITIES = ['routine', 'soon', 'urgent']

function httpError(message, status) {
  const err = new Error(message)
  err.status = status
  return err
}

function normalizeAiResult(json) {
  let department = String(json.department || '').trim()
  let priority = String(json.priority || '').toLowerCase().trim()
  let reason = String(json.reason || '').trim()

  if (!department || !reason) return null

  let matched = DEPARTMENTS.find((d) => d.toLowerCase() === department.toLowerCase()) || null
  if (!matched) {
    matched = DEPARTMENTS.find(
      (d) =>
        department.toLowerCase().includes(d.toLowerCase()) ||
        d.toLowerCase().includes(department.toLowerCase()),
    )
  }
  if (!matched) matched = 'General Medicine'
  if (!PRIORITIES.includes(priority)) priority = 'soon'

  reason = reason.replace(/\b(you have|diagnosed with|this is)\b/gi, 'reported concerns suggest navigating toward')

  return { department: matched, priority, reason }
}

function viaRules(interview, lifestyle) {
  const text = `${interview.symptoms} ${interview.medical_history} ${interview.symptom_duration}`.toLowerCase()

  let department = 'General Medicine'
  let priority = 'soon'
  let reason =
    'Based on the reported symptoms and duration, General Medicine is an appropriate first navigation point for evaluation by a licensed clinician.'

  const rules = [
    [
      'Emergency Medicine',
      'urgent',
      ['chest pain', 'shortness of breath', 'severe bleeding', 'unconscious', 'stroke', 'seizure'],
      'Reported symptoms include potentially time-sensitive concerns; Emergency Medicine navigation is prioritized for urgent clinical assessment.',
    ],
    [
      'Cardiology',
      'urgent',
      ['chest pain', 'palpitation', 'heart', 'blood pressure'],
      'Heart-related symptom language was reported; Cardiology is suggested for specialist navigation (not a diagnosis).',
    ],
    [
      'Pulmonology',
      'soon',
      ['cough', 'wheeze', 'breath', 'asthma', 'lung'],
      'Respiratory symptom language was reported; Pulmonology is a suitable department for further clinical review.',
    ],
    [
      'Gastroenterology',
      'soon',
      ['stomach', 'abdomen', 'vomit', 'diarrhea', 'nausea', 'acid'],
      'Digestive symptom language was reported; Gastroenterology may be an appropriate specialty pathway.',
    ],
    [
      'Neurology',
      'soon',
      ['headache', 'migraine', 'dizziness', 'numbness', 'seizure', 'weakness'],
      'Neurological symptom language was reported; Neurology is suggested for care navigation.',
    ],
    [
      'Dermatology',
      'routine',
      ['rash', 'itch', 'skin', 'acne'],
      'Skin-related concerns were reported; Dermatology is an appropriate specialty navigation option.',
    ],
    [
      'Orthopedics',
      'soon',
      ['joint', 'bone', 'back pain', 'knee', 'fracture', 'sprain'],
      'Musculoskeletal symptom language was reported; Orthopedics may help guide next clinical steps.',
    ],
    [
      'ENT',
      'soon',
      ['throat', 'ear', 'nose', 'sinus', 'tonsil'],
      'Ear/nose/throat symptom language was reported; ENT is a suitable department suggestion.',
    ],
    [
      'Ophthalmology',
      'soon',
      ['eye', 'vision', 'blurry'],
      'Eye/vision concerns were reported; Ophthalmology is suggested for specialist navigation.',
    ],
    [
      'Psychiatry',
      'soon',
      ['anxiety', 'depression', 'panic', 'insomnia', 'stress disorder'],
      'Mental health related concerns were reported; Psychiatry/behavioral health navigation may be appropriate.',
    ],
    [
      'Endocrinology',
      'soon',
      ['thyroid', 'diabetes', 'sugar', 'hormone'],
      'Metabolic/hormonal history or symptom language was reported; Endocrinology may be relevant for navigation.',
    ],
  ]

  outer: for (const [dept, pri, keywords, why] of rules) {
    for (const keyword of keywords) {
      if (text.includes(keyword)) {
        department = dept
        priority = pri
        reason = why
        break outer
      }
    }
  }

  if (lifestyle?.overall_band === 'needs_attention' && priority === 'routine') {
    priority = 'soon'
    reason += ' Lifestyle markers also suggest earlier care coordination follow-up.'
  }

  return {
    department,
    priority,
    reason,
    source: 'rules',
    raw: { engine: 'rule_based_fallback', llm_configured: isLlmConfigured() },
  }
}

function buildPrompt(interview, lifestyle) {
  const departments = DEPARTMENTS.join(', ')
  const lifestyleText = lifestyle
    ? `Overall lifestyle score: ${lifestyle.overall_score}/100 (${lifestyle.overall_band}).`
    : 'Lifestyle analysis not available.'

  return `You are an AI Care Coordinator for CarePilot.
IMPORTANT RULES:
- Never diagnose a disease.
- Never name a specific illness as a confirmed diagnosis.
- Recommend ONLY one medical department from this list: ${departments}
- Choose priority as one of: routine, soon, urgent
- Explain reason based on reported symptoms/context without diagnosing.
- Always remember this is navigation guidance only.

Return ONLY JSON with keys:
{
  "department": "...",
  "priority": "routine|soon|urgent",
  "reason": "..."
}

Patient intake:
- Symptoms: ${interview.symptoms}
- Duration: ${interview.symptom_duration}
- Allergies: ${interview.allergies}
- Medical history: ${interview.medical_history}
- Current medicines: ${interview.current_medicines}
- Lifestyle notes: diet=${interview.diet}; exercise=${interview.exercise}; sleep=${interview.sleep_hours}; water=${interview.water_intake_liters}; smoking=${interview.smoking}; alcohol=${interview.alcohol}; stress=${interview.stress_level}
- ${lifestyleText}`
}

async function viaLlm(interview, lifestyle) {
  if (!isLlmConfigured()) {
    return { ok: false, error: 'not_configured' }
  }
  const meta = await generateJsonWithMeta(buildPrompt(interview, lifestyle))
  if (!meta.data) {
    return { ok: false, error: meta.error || 'gemini_failed' }
  }
  const normalized = normalizeAiResult(meta.data)
  if (!normalized) {
    return { ok: false, error: 'invalid_ai_payload' }
  }
  return {
    ok: true,
    result: {
      ...normalized,
      source: meta.provider || 'gemini',
      raw: { ...meta.data, llm_model: meta.model, llm_provider: meta.provider },
    },
  }
}

export async function recommendSpecialist(interviewId, actor) {
  const interview = await findHealthInterview(interviewId, actor)
  if (!interview) throw httpError('Health interview not found', 404)

  const lifestyle = await findLifestyleByInterview(interviewId, actor)
  const geminiAttempt = await viaLlm(interview, lifestyle)
  const result = geminiAttempt.ok
    ? geminiAttempt.result
    : {
        ...viaRules(interview, lifestyle),
        raw: {
          engine: 'rule_based_fallback',
          llm_configured: isLlmConfigured(),
          llm_error: geminiAttempt.error || null,
        },
      }

  await SpecialistRecommendation.deleteMany({ health_interview_id: interviewId })
  const row = await SpecialistRecommendation.create({
    health_interview_id: interviewId,
    patient_id: interview.patient_id,
    created_by_user_id: actor._id,
    department: result.department,
    priority: result.priority,
    reason: result.reason,
    disclaimer: DISCLAIMER,
    source: result.source,
    raw_response: result.raw || {},
  })

  return row.toPublicJSON()
}

export async function findRecommendationByInterview(interviewId, actor) {
  const interview = await findHealthInterview(interviewId, actor)
  if (!interview) return null
  const row = await SpecialistRecommendation.findOne({ health_interview_id: interviewId }).sort({
    created_at: -1,
  })
  return row ? row.toPublicJSON() : null
}

/**
 * Prefer an LLM-backed recommendation. Re-runs when missing or when a stale
 * rules recommendation exists and an LLM key is configured.
 */
export async function ensureGeminiRecommendation(interviewId, actor, { force = false } = {}) {
  const existing = await findRecommendationByInterview(interviewId, actor)
  const llmSources = ['gemini', 'groq']
  if (!force && existing && llmSources.includes(existing?.source)) return existing
  if (!force && existing && !isLlmConfigured()) return existing
  if (!force && existing?.source === 'rules' && !isLlmConfigured()) return existing
  return recommendSpecialist(interviewId, actor)
}

export function allowedDepartments() {
  return DEPARTMENTS
}

/** Stateless prediction for eval / demos. engine: rules|gemini|auto */
export async function predictFromText(symptoms, duration = '', engine = 'auto') {
  const interview = {
    symptoms,
    symptom_duration: duration || 'unspecified',
    allergies: 'none stated',
    medical_history: 'none stated',
    current_medicines: 'none stated',
    diet: '',
    exercise: '',
    sleep_hours: '',
    water_intake_liters: '',
    smoking: 'no',
    alcohol: 'no',
    stress_level: 'moderate',
  }

  if (engine === 'rules') {
    const r = viaRules(interview, null)
    return {
      department: r.department,
      priority: r.priority,
      reason: r.reason,
      source: 'rules',
    }
  }

  if (engine === 'gemini') {
    const g = await viaLlm(interview, null)
    if (!g.ok) return null
    return {
      department: g.result.department,
      priority: g.result.priority,
      reason: g.result.reason,
      source: g.result.source || 'gemini',
    }
  }

  const g = await viaLlm(interview, null)
  if (g.ok) {
    return {
      department: g.result.department,
      priority: g.result.priority,
      reason: g.result.reason,
      source: g.result.source || 'gemini',
    }
  }
  const r = viaRules(interview, null)
  return {
    department: r.department,
    priority: r.priority,
    reason: r.reason,
    source: 'rules',
  }
}

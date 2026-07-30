import { DISCLAIMER } from '../config/constants.js'
import { isGeminiConfigured } from '../utils/gemini.js'
import { predictFromText } from './specialistRecommendationService.js'

function httpError(message, status) {
  const err = new Error(message)
  err.status = status
  return err
}

function deptMatch(a, b) {
  return String(a || '').toLowerCase() === String(b || '').toLowerCase()
}

export function goldenCases() {
  return [
    { id: 'c01', symptoms: 'Crushing chest pain radiating to left arm with sweating', duration: '30 minutes', gold_department: 'Emergency Medicine', gold_priority: 'urgent', note: 'Time-sensitive cardiac presentation language' },
    { id: 'c02', symptoms: 'Palpitations and high blood pressure readings at home', duration: '1 week', gold_department: 'Cardiology', gold_priority: 'urgent', note: 'Heart-related symptoms' },
    { id: 'c03', symptoms: 'Persistent dry cough and wheezing worse at night', duration: '3 weeks', gold_department: 'Pulmonology', gold_priority: 'soon', note: 'Respiratory' },
    { id: 'c04', symptoms: 'Burning stomach pain after meals with acid reflux', duration: '2 months', gold_department: 'Gastroenterology', gold_priority: 'soon', note: 'GI' },
    { id: 'c05', symptoms: 'Severe migraine headache with dizziness and numbness in hand', duration: '2 days', gold_department: 'Neurology', gold_priority: 'soon', note: 'Neuro' },
    { id: 'c06', symptoms: 'Itchy red rash on arms and face after new soap', duration: '4 days', gold_department: 'Dermatology', gold_priority: 'routine', note: 'Skin' },
    { id: 'c07', symptoms: 'Knee swelling and joint pain after a fall while jogging', duration: '5 days', gold_department: 'Orthopedics', gold_priority: 'soon', note: 'MSK' },
    { id: 'c08', symptoms: 'Ear pain, sinus pressure, and sore throat', duration: '1 week', gold_department: 'ENT', gold_priority: 'soon', note: 'ENT' },
    { id: 'c09', symptoms: 'Blurry vision in one eye and eye redness', duration: '3 days', gold_department: 'Ophthalmology', gold_priority: 'soon', note: 'Eye' },
    { id: 'c10', symptoms: 'Panic attacks, anxiety, and insomnia for weeks', duration: '6 weeks', gold_department: 'Psychiatry', gold_priority: 'soon', note: 'Mental health' },
    { id: 'c11', symptoms: 'Known diabetes with rising sugar readings and fatigue', duration: '1 month', gold_department: 'Endocrinology', gold_priority: 'soon', note: 'Metabolic' },
    { id: 'c12', symptoms: 'Mild fever and general tiredness after travel', duration: '2 days', gold_department: 'General Medicine', gold_priority: 'soon', note: 'General' },
    { id: 'c13', symptoms: 'Sudden shortness of breath and inability to speak full sentences', duration: '1 hour', gold_department: 'Emergency Medicine', gold_priority: 'urgent', note: 'Emergency breathing' },
    { id: 'c14', symptoms: 'Chronic back pain radiating down the leg after lifting', duration: '3 weeks', gold_department: 'Orthopedics', gold_priority: 'soon', note: 'Spine/MSK' },
    { id: 'c15', symptoms: 'Frequent urination and thyroid medication concerns', duration: '2 months', gold_department: 'Endocrinology', gold_priority: 'soon', note: 'Hormone/metabolic cues' },
    { id: 'c16', symptoms: 'Acne and blackheads on face and back', duration: '4 months', gold_department: 'Dermatology', gold_priority: 'routine', note: 'Derm routine' },
    { id: 'c17', symptoms: 'Recurrent nosebleeds and blocked nose', duration: '2 weeks', gold_department: 'ENT', gold_priority: 'soon', note: 'Nasal' },
    { id: 'c18', symptoms: 'Seizure-like episode with confusion afterward', duration: 'yesterday', gold_department: 'Neurology', gold_priority: 'soon', note: 'Seizure language' },
    { id: 'c19', symptoms: 'Child with fever and ear tugging', duration: '2 days', gold_department: 'Pediatrics', gold_priority: 'soon', note: 'Pediatric cue — may fall to ENT/GM on rules' },
    { id: 'c20', symptoms: 'Lower abdominal pain related to menstrual cycle', duration: '1 week', gold_department: 'Gynecology', gold_priority: 'soon', note: 'Gyne cue — may fall to GM on rules' },
    { id: 'c21', symptoms: 'Painful urination and flank discomfort', duration: '4 days', gold_department: 'Urology', gold_priority: 'soon', note: 'Urology cue — may fall to GM on rules' },
    { id: 'c22', symptoms: 'Asthma history with increased inhaler use and night cough', duration: '10 days', gold_department: 'Pulmonology', gold_priority: 'soon', note: 'Asthma/lung' },
    { id: 'c23', symptoms: 'Depression low mood and loss of interest in daily activities', duration: '2 months', gold_department: 'Psychiatry', gold_priority: 'soon', note: 'Mood' },
    { id: 'c24', symptoms: 'Heart racing after caffeine and occasional chest tightness', duration: '1 week', gold_department: 'Cardiology', gold_priority: 'urgent', note: 'Cardiac language' },
    { id: 'c25', symptoms: 'Watery diarrhea and vomiting after street food', duration: '1 day', gold_department: 'Gastroenterology', gold_priority: 'soon', note: 'GI acute' },
    { id: 'c26', symptoms: 'Sprained ankle unable to bear weight', duration: '1 day', gold_department: 'Orthopedics', gold_priority: 'soon', note: 'Injury' },
    { id: 'c27', symptoms: 'Sudden vision loss curtain over eye', duration: 'hours', gold_department: 'Ophthalmology', gold_priority: 'soon', note: 'Eye urgent language' },
    { id: 'c28', symptoms: 'Unexplained weight changes and hormone concerns', duration: '3 months', gold_department: 'Endocrinology', gold_priority: 'soon', note: 'Hormone' },
  ]
}

export async function runRoutingEval(actor, options = {}) {
  if (!['admin', 'navigator', 'doctor'].includes(actor.role)) {
    throw httpError('Forbidden', 403)
  }

  const includeGemini =
    !Object.prototype.hasOwnProperty.call(options, 'include_gemini') ||
    Boolean(options.include_gemini)
  let limit = Number(options.limit ?? 28)
  limit = Math.max(5, Math.min(28, Number.isNaN(limit) ? 28 : limit))

  const cases = goldenCases().slice(0, limit)
  const rows = []
  let geminiHits = 0
  let rulesHits = 0
  let geminiRan = 0
  let bothAgreeGold = 0
  const geminiConfigured = isGeminiConfigured()

  for (const gold of cases) {
    const rules = await predictFromText(gold.symptoms, gold.duration, 'rules')
    const rulesMatch = deptMatch(rules?.department, gold.gold_department)
    if (rulesMatch) rulesHits += 1

    let gemini = null
    let geminiMatch = false
    if (includeGemini && geminiConfigured) {
      gemini = await predictFromText(gold.symptoms, gold.duration, 'gemini')
      if (gemini) {
        geminiRan += 1
        geminiMatch = deptMatch(gemini.department, gold.gold_department)
        if (geminiMatch) geminiHits += 1
      }
    }

    if (rulesMatch && geminiMatch) bothAgreeGold += 1

    rows.push({
      id: gold.id,
      symptoms: gold.symptoms,
      duration: gold.duration,
      gold_department: gold.gold_department,
      gold_priority: gold.gold_priority,
      note: gold.note,
      rules: {
        department: rules?.department || null,
        priority: rules?.priority || null,
        match_gold: rulesMatch,
      },
      gemini: gemini
        ? {
            department: gemini.department,
            priority: gemini.priority,
            match_gold: geminiMatch,
            source: gemini.source,
          }
        : null,
    })
  }

  const total = cases.length
  return {
    summary: {
      total_cases: total,
      rules_accuracy_pct: total ? Math.round((rulesHits / total) * 1000) / 10 : 0,
      gemini_accuracy_pct: geminiRan ? Math.round((geminiHits / geminiRan) * 1000) / 10 : null,
      gemini_cases_scored: geminiRan,
      rules_hits: rulesHits,
      gemini_hits: geminiHits,
      both_match_gold: bothAgreeGold,
      gemini_configured: geminiConfigured,
      include_gemini: includeGemini,
    },
    cases: rows,
    disclaimer: DISCLAIMER,
    methodology:
      'Gold labels are clinician-style department navigation targets (not diagnoses). Match is exact allowlisted department string.',
  }
}

import { LifestyleAnalysis } from '../models/LifestyleAnalysis.js'
import { generateJson, generateJsonWithMeta, isLlmConfigured } from '../utils/gemini.js'
import { DISCLAIMER, findHealthInterview } from './healthInterviewService.js'

function httpError(message, status) {
  const err = new Error(message)
  err.status = status
  return err
}

function factor(key, label, score, note) {
  const s = Math.max(0, Math.min(100, score))
  const band = s >= 75 ? 'good' : s >= 50 ? 'fair' : 'needs_attention'
  return { key, label, score: s, band, note }
}

function scoreDiet(diet) {
  const text = String(diet || '').toLowerCase()
  let score = 55
  let note = 'Diet details were limited; maintain balanced meals with vegetables and protein.'
  if (!text || text === 'not provided') {
    score = 45
    note = 'Diet was not provided. Capture meal patterns in the next follow-up.'
  } else if (text.includes('junk') || text.includes('fried') || text.includes('fast food')) {
    score = 35
    note = 'Diet appears high in processed/fried foods. Prefer home-cooked balanced plates.'
  } else if (text.includes('balanced') || text.includes('vegetarian') || text.includes('home')) {
    score = 80
    note = 'Diet pattern looks generally supportive. Keep portion consistency.'
  } else if (text.includes('vegan') || text.includes('mediterranean')) {
    score = 85
    note = 'Diet pattern aligns with generally healthy eating styles.'
  }
  return factor('diet', 'Diet', score, note)
}

function scoreExercise(exercise) {
  const text = String(exercise || '').toLowerCase()
  let score = 50
  let note = 'Aim for regular movement most days of the week.'
  if (!text || text === 'not provided' || text.includes('none') || text.includes('sedentary')) {
    score = 30
    note = 'Little or no exercise reported. Start with short daily walks.'
  } else if (text.includes('walk') || text.includes('yoga') || text.includes('gym') || text.includes('run')) {
    score = 78
    note = 'Activity is present. Keep consistency and recovery days.'
  } else if (text.includes('daily') || text.includes('5x') || text.includes('athlete')) {
    score = 88
    note = 'Strong activity pattern reported.'
  }
  return factor('exercise', 'Exercise', score, note)
}

function scoreSleep(hours) {
  if (hours == null) {
    return factor('sleep', 'Sleep', 45, 'Sleep duration missing. Target about 7–9 hours for most adults.')
  }
  if (hours < 5) return factor('sleep', 'Sleep', 25, 'Sleep appears very low. Prioritize a consistent bedtime routine.')
  if (hours < 6.5) return factor('sleep', 'Sleep', 45, 'Sleep is below common adult targets. Try winding down earlier.')
  if (hours <= 9) return factor('sleep', 'Sleep', 85, 'Sleep duration is within a generally healthy adult range.')
  return factor('sleep', 'Sleep', 60, 'Sleep duration is long; check sleep quality and daytime energy.')
}

function scoreWater(liters) {
  if (liters == null) {
    return factor(
      'water',
      'Water intake',
      45,
      'Water intake not provided. A common adult target is around 2–3 liters/day (individual needs vary).',
    )
  }
  if (liters < 1) return factor('water', 'Water intake', 30, 'Fluid intake looks low. Increase water gradually through the day.')
  if (liters < 1.8) return factor('water', 'Water intake', 55, 'Hydration may be below common guidance. Keep a bottle nearby.')
  if (liters <= 3.5) return factor('water', 'Water intake', 85, 'Hydration level looks generally adequate.')
  return factor('water', 'Water intake', 65, 'Intake is high; ensure this matches climate/activity and clinician guidance.')
}

function scoreSmoking(smoking) {
  if (smoking === 'no') return factor('smoking', 'Smoking', 95, 'No smoking reported — keep it that way.')
  if (smoking === 'occasional') {
    return factor('smoking', 'Smoking', 45, 'Occasional smoking increases health risk. Consider reduction support.')
  }
  if (smoking === 'daily') {
    return factor('smoking', 'Smoking', 20, 'Daily smoking is a major lifestyle risk factor. Seek cessation support.')
  }
  return factor('smoking', 'Smoking', 50, 'Smoking status unclear.')
}

function scoreAlcohol(alcohol) {
  if (alcohol === 'no') return factor('alcohol', 'Alcohol', 95, 'No alcohol use reported.')
  if (alcohol === 'occasional') {
    return factor('alcohol', 'Alcohol', 70, 'Occasional alcohol use — keep within low-risk limits if continuing.')
  }
  if (alcohol === 'frequent') {
    return factor('alcohol', 'Alcohol', 35, 'Frequent alcohol use may impact sleep, stress, and recovery.')
  }
  return factor('alcohol', 'Alcohol', 50, 'Alcohol status unclear.')
}

function scoreStress(stress) {
  if (stress === 'low') return factor('stress', 'Stress', 90, 'Stress level is reported as low.')
  if (stress === 'moderate') {
    return factor('stress', 'Stress', 65, 'Moderate stress — use brief daily recovery habits (walks, breathing, breaks).')
  }
  if (stress === 'high') {
    return factor('stress', 'Stress', 35, 'High stress reported — prioritize recovery routines and professional support if needed.')
  }
  return factor('stress', 'Stress', 50, 'Stress level unclear.')
}

function overallFromFactors(factors) {
  let total = 0
  const focus = []
  for (const f of factors) {
    total += f.score
    if (f.score < 55) focus.push(f.label)
  }
  const score = Math.round(total / Math.max(1, factors.length))
  const band = score >= 75 ? 'good' : score >= 50 ? 'fair' : 'needs_attention'
  return { score, band, focus_areas: focus }
}

function buildInsights(factors, interview) {
  const insights = factors.map((f) => ({
    factor: f.key,
    text: `${f.label}: ${f.note}`,
  }))
  insights.push({
    factor: 'context',
    text: `Based on interview #${interview.id} lifestyle intake. This is wellness coordination guidance only.`,
  })
  return insights
}

function buildRecommendations(factors) {
  const map = {
    diet: 'Plan 1–2 balanced meals with vegetables/protein each day this week.',
    exercise: 'Schedule 20–30 minutes of walking on at least 4 days.',
    sleep: 'Set a fixed bedtime and reduce screens 30 minutes before sleep.',
    water: 'Track water in the morning/afternoon/evening to reach a steady daily target.',
    smoking: 'Discuss a quit plan or nicotine-replacement options with a clinician.',
    alcohol: 'Set alcohol-free weekdays and monitor sleep quality.',
    stress: 'Use a 5-minute breathing or stretch break twice daily.',
  }
  const recs = []
  for (const f of factors) {
    if (f.score >= 75) continue
    recs.push(map[f.key] || 'Review this lifestyle area with your care team.')
  }
  if (!recs.length) {
    recs.push('Maintain current healthy routines and re-check after the next interview.')
  }
  recs.push(DISCLAIMER)
  return recs
}

async function viaLlmNarrative(interview, factors, overall) {
  if (!isLlmConfigured()) return null
  const factorLines = factors
    .map((f) => `- ${f.label}: score ${f.score}/100 (${f.band}); ${f.note}`)
    .join('\n')
  const prompt = `You are a care-coordination assistant for a clinic app (NOT a doctor).
Rewrite lifestyle guidance in clear, supportive language. Do NOT diagnose disease.
Return ONLY JSON:
{
  "summary_text": "2-4 sentences",
  "insights": [{"factor":"diet|exercise|sleep|water|smoking|alcohol|stress|context","text":"..."}],
  "recommendations": ["actionable tip", "..."]
}

Patient lifestyle intake:
- Diet: ${interview.diet}
- Exercise: ${interview.exercise}
- Sleep hours: ${interview.sleep_hours}
- Water liters: ${interview.water_intake_liters}
- Smoking: ${interview.smoking}
- Alcohol: ${interview.alcohol}
- Stress: ${interview.stress_level}
- Symptoms context (for coordination only): ${interview.symptoms}
- Duration: ${interview.symptom_duration}

Scored factors (keep scores as context; do not invent new scores):
Overall ${overall.score}/100 (${overall.band}). Focus: ${(overall.focus_areas.length ? overall.focus_areas : ['none']).join(', ')}.
${factorLines}

Always include this disclaimer once in recommendations or summary: ${DISCLAIMER}`

  const meta = await generateJsonWithMeta(prompt)
  const json = meta.data
  if (!json || typeof json !== 'object') return null

  const summary_text = String(json.summary_text || '').trim()
  const insights = Array.isArray(json.insights)
    ? json.insights
        .map((i) => ({
          factor: String(i?.factor || 'context').trim() || 'context',
          text: String(i?.text || '').trim(),
        }))
        .filter((i) => i.text)
    : []
  const recommendations = Array.isArray(json.recommendations)
    ? json.recommendations.map((r) => String(r || '').trim()).filter(Boolean)
    : []

  if (!summary_text || !insights.length || !recommendations.length) return null
  if (!recommendations.some((r) => /not a medical diagnosis/i.test(r))) {
    recommendations.push(DISCLAIMER)
  }

  return { summary_text, insights, recommendations, source: meta.provider || 'gemini' }
}

export async function analyzeLifestyle(interviewId, actor) {
  const interview = await findHealthInterview(interviewId, actor)
  if (!interview) throw httpError('Health interview not found', 404)

  const factors = [
    scoreDiet(interview.diet),
    scoreExercise(interview.exercise),
    scoreSleep(interview.sleep_hours),
    scoreWater(interview.water_intake_liters),
    scoreSmoking(interview.smoking),
    scoreAlcohol(interview.alcohol),
    scoreStress(interview.stress_level),
  ]
  const overall = overallFromFactors(factors)
  const rulesInsights = buildInsights(factors, interview)
  const rulesRecs = buildRecommendations(factors)
  const rulesSummary = `Lifestyle coordination summary for interview #${interview.id}: overall score ${overall.score}/100 (${overall.band}). Focus areas: ${(overall.focus_areas.length ? overall.focus_areas : ['none']).join(', ')}. ${DISCLAIMER}`

  const gemini = await viaLlmNarrative(interview, factors, overall)
  const insights = gemini?.insights || rulesInsights
  const recommendations = gemini?.recommendations || rulesRecs
  const summary_text = gemini?.summary_text || rulesSummary
  const source = gemini?.source || 'rules'

  await LifestyleAnalysis.deleteMany({ health_interview_id: interviewId })
  const row = await LifestyleAnalysis.create({
    health_interview_id: interviewId,
    patient_id: interview.patient_id,
    analyzed_by_user_id: actor._id,
    overall_score: overall.score,
    overall_band: overall.band,
    factors,
    insights,
    recommendations,
    summary_text,
    source,
  })

  return row.toPublicJSON(DISCLAIMER)
}

export async function findLifestyleByInterview(interviewId, actor) {
  const interview = await findHealthInterview(interviewId, actor)
  if (!interview) return null
  const row = await LifestyleAnalysis.findOne({ health_interview_id: interviewId }).sort({
    created_at: -1,
  })
  return row ? row.toPublicJSON(DISCLAIMER) : null
}

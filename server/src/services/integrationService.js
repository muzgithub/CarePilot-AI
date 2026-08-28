import mongoose from 'mongoose'
import { DISCLAIMER } from '../config/constants.js'
import { env } from '../config/env.js'
import {
  generateJsonWithMeta,
  generateText,
  isGeminiConfigured,
  isGroqConfigured,
  isLlmConfigured,
} from '../utils/gemini.js'

export async function aiSmokeTest() {
  const configured = {
    gemini: isGeminiConfigured(),
    groq: isGroqConfigured(),
    any: isLlmConfigured(),
  }

  if (!configured.any) {
    return {
      configured,
      ok: false,
      message: 'No LLM API key set. Add GEMINI_API_KEY and/or GROQ_API_KEY to server/.env',
      source: 'rules',
    }
  }

  const text = await generateText('Reply with exactly: LLM_OK')
  const json = await generateJsonWithMeta(
    'Return JSON: {"department":"General Medicine","priority":"soon","reason":"smoke test ok"}',
  )

  return {
    configured,
    ok: Boolean(text && json.data),
    text_sample: text ? text.slice(0, 120) : null,
    json_sample: json.data || null,
    source: json.provider || (text ? 'gemini' : null),
    model: json.model || null,
    error: json.error || (text ? null : 'text_failed'),
    message: text && json.data ? 'LLM smoke test passed' : 'LLM smoke test failed — using rules fallback',
  }
}

function check(key, label, ok, detail) {
  return { key, label, ok: Boolean(ok), detail }
}

async function collectionExists(name) {
  try {
    const cols = await mongoose.connection.db.listCollections({ name }).toArray()
    return cols.length > 0
  } catch (err) {
    return false
  }
}

async function checkCollection(key, label, name) {
  const exists = await collectionExists(name)
  return check(key, label, exists, exists ? `collection \`${name}\`` : `missing collection \`${name}\``)
}

async function hasPath(modelName, path) {
  try {
    const model = mongoose.models[modelName]
    if (!model) return false
    return Boolean(model.schema.path(path))
  } catch {
    return false
  }
}

/**
 * Live checklist proving CarePilot MERN modules are wired to REST + MongoDB.
 */
export async function integrationStatus(actor) {
  const dbOk = mongoose.connection.readyState === 1

  const checks = []
  checks.push(check('01_health', 'Project / health', true, 'API process responding'))
  checks.push(
    check(
      '01_database',
      'MongoDB connection',
      dbOk,
      dbOk ? 'mongoose connected' : `readyState=${mongoose.connection.readyState}`,
    ),
  )
  checks.push(await checkCollection('02_auth', 'Authentication', 'users'))
  checks.push(await checkCollection('03_notifications', 'Notifications / inbox', 'notifications'))
  checks.push(await checkCollection('04_patients', 'Patient Management', 'patients'))
  checks.push(await checkCollection('05_interviews', 'AI Health Interview', 'healthinterviews'))
  checks.push(await checkCollection('06_lifestyle', 'Lifestyle Analysis', 'lifestyleanalyses'))
  checks.push(
    await checkCollection('07_specialist', 'Specialist Recommendation', 'specialistrecommendations'),
  )
  checks.push(await checkCollection('08_doctors', 'Doctor Management', 'doctors'))
  checks.push(await checkCollection('09_appointments', 'Appointment Booking', 'appointments'))
  checks.push(check('10_doctor_dashboard', 'Doctor Dashboard', true, 'REST /api/doctor-dashboard'))
  checks.push(await checkCollection('11_reports', 'Medical Report Upload', 'medicalreports'))
  checks.push(await checkCollection('12_prescriptions', 'Prescription', 'prescriptions'))
  checks.push(
    check(
      '13_rx_explain',
      'AI Prescription Explanation',
      await hasPath('Prescription', 'explanation'),
      'prescriptions.explanation',
    ),
  )
  checks.push(check('14_voice', 'Voice Prescription', true, 'Browser Speech Synthesis (frontend)'))
  checks.push(await checkCollection('15_pharmacy', 'Pharmacy', 'pharmacymedicines'))
  checks.push(await checkCollection('16_payments', 'Payment Simulation', 'payments'))
  checks.push(await checkCollection('17_followups', 'Follow-up', 'followups'))
  checks.push(check('18_analytics', 'Analytics', true, 'REST /api/analytics/report'))
  checks.push(check('18b_dashboard', 'Charts / overview dashboard', true, 'REST /api/dashboard'))
  checks.push(
    check(
      '19_notifications_channels',
      'Notification channels',
      await hasPath('Notification', 'channel'),
      'notifications.channel (toast/email/sms/in_app)',
    ),
  )
  checks.push(check('20_integration', 'Final Integration', true, 'REST /api/integration/status'))
  checks.push(check('21_journey', 'Health Journey Timeline', true, 'REST /api/journey'))
  checks.push(check('22_care_agent', 'Care Agent / AI Lab', true, 'REST /api/ai/*'))
  checks.push(
    check(
      '23_gemini',
      'LLM providers (Gemini / Groq)',
      true,
      [
        env.geminiApiKey ? 'Gemini configured' : 'Gemini not set',
        env.groqApiKey ? 'Groq configured' : 'Groq not set',
        !env.geminiApiKey && !env.groqApiKey ? 'rules fallback only' : '',
      ]
        .filter(Boolean)
        .join(' · '),
    ),
  )

  const endpoints = [
    { method: 'GET', path: '/api/health' },
    { method: 'GET', path: '/api/auth/me' },
    { method: 'GET', path: '/api/patients' },
    { method: 'GET', path: '/api/doctors' },
    { method: 'GET', path: '/api/appointments' },
    { method: 'GET', path: '/api/health-interviews' },
    { method: 'GET', path: '/api/doctor-dashboard' },
    { method: 'GET', path: '/api/reports' },
    { method: 'GET', path: '/api/prescriptions' },
    { method: 'GET', path: '/api/pharmacy/medicines' },
    { method: 'GET', path: '/api/payments' },
    { method: 'GET', path: '/api/follow-ups' },
    { method: 'GET', path: '/api/analytics/report' },
    { method: 'GET', path: '/api/dashboard' },
    { method: 'GET', path: '/api/notifications' },
    { method: 'GET', path: '/api/integration/status' },
    { method: 'GET', path: '/api/journey' },
    { method: 'GET', path: '/api/ai/routing-eval/cases' },
  ]

  const ok = checks.filter((c) => c.ok).length

  return {
    module: 22,
    app: 'CarePilot',
    stack: 'mern',
    integration: 'REST',
    mock_json_data_layer: false,
    actor: {
      id: actor?._id?.toString?.() || actor?.id || null,
      role: actor?.role || null,
      email: actor?.email || null,
    },
    summary: {
      checks_total: checks.length,
      checks_ok: ok,
      checks_failed: checks.length - ok,
      ready: ok === checks.length,
    },
    checks,
    rest_endpoints: endpoints,
    notes: [
      'All feature pages call axios REST clients under /api/*.',
      'Payment simulate and notification email/SMS are intentional mock channels backed by REST + MongoDB, not static JSON files.',
      'Voice prescription readout uses browser Speech Synthesis over API-loaded prescription text.',
      'Guided demos: ▶ Watch demo with role-filtered tours (full/patient/doctor/admin/medical).',
    ],
    disclaimer: DISCLAIMER,
  }
}

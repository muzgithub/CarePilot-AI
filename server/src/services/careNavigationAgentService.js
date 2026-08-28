import { DISCLAIMER } from '../config/constants.js'
import { Doctor } from '../models/Doctor.js'
import { Appointment } from '../models/Appointment.js'
import { isLlmConfigured } from '../utils/gemini.js'
import { assignDoctor, suggestionsForInterview } from './assignmentService.js'
import { findHealthInterview } from './healthInterviewService.js'
import { analyzeLifestyle } from './lifestyleAnalysisService.js'
import { recommendSpecialist } from './specialistRecommendationService.js'

function httpError(message, status) {
  const err = new Error(message)
  err.status = status
  return err
}

function clip(text, max) {
  const t = String(text || '').trim()
  if (t.length <= max) return t
  return `${t.slice(0, max - 1)}…`
}

async function softSlotHints(doctorId, date) {
  try {
    const doctor = await Doctor.findOne({ _id: doctorId, is_active: true })
    if (!doctor) return { ok: false, slots: [], message: 'Doctor not found' }

    let day = new Date(`${date}T00:00:00`)
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    if (day < today) {
      const tomorrow = new Date(today)
      tomorrow.setDate(tomorrow.getDate() + 1)
      date = tomorrow.toISOString().slice(0, 10)
      day = tomorrow
    }

    const weekday = day.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
    const hours = (doctor.working_hours || []).find((h) => h.day_of_week === weekday)
    if (!hours || !hours.is_available) {
      return { ok: true, slots: [], message: `Doctor not available on ${date}` }
    }

    const start = String(hours.start_time).slice(0, 5)
    const end = String(hours.end_time).slice(0, 5)
    let cursor = new Date(`${date}T${start}:00`)
    const endAt = new Date(`${date}T${end}:00`)
    const now = new Date()

    const bookedRows = await Appointment.find({
      doctor_id: doctorId,
      status: 'scheduled',
      scheduled_at: {
        $gte: new Date(`${date}T00:00:00`),
        $lt: new Date(`${date}T23:59:59`),
      },
    }).select('scheduled_at')

    const booked = new Set(
      bookedRows.map((r) => {
        const d = new Date(r.scheduled_at)
        const pad = (n) => String(n).padStart(2, '0')
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
      }),
    )

    const open = []
    while (cursor < endAt && open.length < 5) {
      const slotEnd = new Date(cursor.getTime() + 30 * 60 * 1000)
      if (slotEnd > endAt) break
      const pad = (n) => String(n).padStart(2, '0')
      const key = `${date} ${pad(cursor.getHours())}:${pad(cursor.getMinutes())}`
      if (cursor >= now && !booked.has(key)) {
        open.push({
          start: `${key}:00`.replace(' ', 'T').replace('T', ' ').slice(0, 19),
          end: `${date} ${pad(slotEnd.getHours())}:${pad(slotEnd.getMinutes())}:00`,
          label: cursor.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }),
          available: true,
        })
        // Fix start format to match PHP: Y-m-d H:i:s
        open[open.length - 1].start = `${date} ${pad(cursor.getHours())}:${pad(cursor.getMinutes())}:00`
      }
      cursor = slotEnd
    }

    return { ok: true, slots: open }
  } catch (e) {
    return { ok: false, slots: [], message: e.message }
  }
}

export async function runCareNavigationAgent(interviewId, actor, input = {}) {
  const interview = await findHealthInterview(interviewId, actor)
  if (!interview) throw httpError('Health interview not found', 404)

  const steps = []
  const confirmDoctorId = String(input.confirm_doctor_id || '').trim()
  let slotDate = String(input.slot_date || '').trim()
  if (!/^\d{4}-\d{2}-\d{2}$/.test(slotDate)) {
    const t = new Date()
    t.setDate(t.getDate() + 1)
    slotDate = t.toISOString().slice(0, 10)
  }

  steps.push({
    id: 'intake',
    label: 'Review intake',
    status: 'done',
    detail: {
      patient_id: interview.patient_id,
      patient_name: interview.patient_name,
      symptoms_preview: clip(interview.symptoms, 160),
      duration: interview.symptom_duration,
    },
  })

  let lifestyle = null
  try {
    lifestyle = await analyzeLifestyle(interviewId, actor)
    steps.push({
      id: 'lifestyle',
      label: 'Lifestyle analysis',
      status: 'done',
      detail: {
        overall_score: lifestyle.overall_score,
        overall_band: lifestyle.overall_band,
        engine: lifestyle.source || 'rules',
        source: lifestyle.source || 'rules',
      },
    })
  } catch (e) {
    steps.push({
      id: 'lifestyle',
      label: 'Lifestyle analysis',
      status: 'error',
      detail: { message: e.message },
    })
  }

  let recommendation = null
  try {
    recommendation = await recommendSpecialist(interviewId, actor)
    steps.push({
      id: 'department',
      label: 'Department recommendation',
      status: 'done',
      detail: {
        department: recommendation.department,
        priority: recommendation.priority,
        reason: recommendation.reason,
        source: recommendation.source,
      },
    })
  } catch (e) {
    steps.push({
      id: 'department',
      label: 'Department recommendation',
      status: 'error',
      detail: { message: e.message },
    })
  }

  let suggestions = null
  let draft = null
  const canAssign = ['admin', 'navigator'].includes(actor.role)

  if (canAssign && recommendation) {
    try {
      suggestions = await suggestionsForInterview(interviewId, actor)
      const doctors = suggestions.suggested_doctors || []
      const top = doctors[0] || null
      if (top) {
        draft = {
          doctor_id: top.id,
          doctor_name: top.full_name,
          department: top.department,
          has_login: Boolean(top.has_login || top.user_id),
        }
      }
      steps.push({
        id: 'doctors',
        label: 'Match doctors',
        status: 'done',
        detail: {
          suggested_department: suggestions.suggested_department,
          count: doctors.length,
          draft,
        },
      })
    } catch (e) {
      steps.push({
        id: 'doctors',
        label: 'Match doctors',
        status: 'error',
        detail: { message: e.message },
      })
    }
  } else {
    steps.push({
      id: 'doctors',
      label: 'Match doctors',
      status: canAssign ? 'skipped' : 'waiting_admin',
      detail: {
        message: canAssign
          ? 'No recommendation available for matching.'
          : 'Admin/navigator confirms doctor assignment. Patient path stops at department suggestion.',
      },
    })
  }

  let assignment = null
  if (canAssign && confirmDoctorId) {
    try {
      assignment = await assignDoctor(
        {
          patient_id: interview.patient_id,
          doctor_id: confirmDoctorId,
          health_interview_id: interviewId,
          recommended_department: recommendation?.department || '',
          notes: 'Assigned via Care Navigation Agent (human confirmed).',
        },
        actor,
      )
      steps.push({
        id: 'assign',
        label: 'Confirm assignment',
        status: 'done',
        detail: {
          assignment_id: assignment.id,
          doctor_name: assignment.doctor_name,
        },
      })
    } catch (e) {
      steps.push({
        id: 'assign',
        label: 'Confirm assignment',
        status: 'error',
        detail: { message: e.message },
      })
    }
  } else {
    steps.push({
      id: 'assign',
      label: 'Confirm assignment',
      status: canAssign ? 'needs_confirm' : 'waiting_admin',
      detail: {
        message: canAssign
          ? 'Select a doctor and confirm. Agent never auto-assigns.'
          : 'Waiting for admin to confirm a doctor.',
        draft,
      },
    })
  }

  let slotHints = []
  const slotDoctorId = confirmDoctorId || draft?.doctor_id || ''
  if (slotDoctorId) {
    const soft = await softSlotHints(slotDoctorId, slotDate)
    slotHints = soft.slots
    steps.push({
      id: 'slots',
      label: 'Visit slot hints',
      status: soft.ok ? 'done' : 'error',
      detail: {
        date: slotDate,
        doctor_id: slotDoctorId,
        hint_count: slotHints.length,
        slots: slotHints,
        message: soft.message || null,
      },
    })
  } else {
    steps.push({
      id: 'slots',
      label: 'Visit slot hints',
      status: 'skipped',
      detail: { message: 'No doctor selected yet for slot hints.' },
    })
  }

  const doneCount = steps.filter((s) => s.status === 'done').length
  const assignFailed = steps.some((s) => s.id === 'assign' && s.status === 'error')

  return {
    agent: 'care_navigation_v1',
    interview_id: interviewId,
    patient_id: interview.patient_id,
    progress: {
      completed_steps: doneCount,
      total_steps: steps.length,
      percent: Math.round((doneCount / Math.max(1, steps.length)) * 100),
    },
    steps,
    lifestyle,
    recommendation,
    suggestions,
    draft_assignment: draft,
    assignment,
    slot_date: slotDate,
    slot_hints: slotHints,
    // Keep confirm UI available until an assignment actually exists (failed confirm stays retryable).
    needs_confirm: canAssign && !assignment && (draft !== null || Boolean(suggestions?.suggested_doctors?.length)),
    assign_error: assignFailed
      ? steps.find((s) => s.id === 'assign' && s.status === 'error')?.detail?.message ||
        'Doctor assignment failed'
      : null,
    llm_configured: isLlmConfigured(),
    disclaimer: DISCLAIMER,
  }
}

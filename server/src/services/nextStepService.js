import mongoose from 'mongoose'
import { Appointment } from '../models/Appointment.js'
import { Assignment } from '../models/Assignment.js'
import { ContactEnquiry } from '../models/ContactEnquiry.js'
import { Doctor } from '../models/Doctor.js'
import { FollowUp } from '../models/FollowUp.js'
import { GuestBookingRequest } from '../models/GuestBookingRequest.js'
import { HealthInterview } from '../models/HealthInterview.js'
import { Patient } from '../models/Patient.js'
import { Payment } from '../models/Payment.js'
import { PharmacyMedicine } from '../models/PharmacyMedicine.js'
import { PharmacyOrder } from '../models/PharmacyOrder.js'
import { Prescription } from '../models/Prescription.js'
import { careProgressForPatient } from './journeyService.js'

function startOfDay(d = new Date()) {
  const x = new Date(d)
  x.setHours(0, 0, 0, 0)
  return x
}

function endOfDay(d = new Date()) {
  const x = startOfDay(d)
  x.setDate(x.getDate() + 1)
  return x
}

function step(title, hint, to, { icon = '→', ai = false, priority = 0, action = null } = {}) {
  return { title, hint, to, icon, ai_enabled: ai, priority, action }
}

function pathMatches(pathname, target) {
  if (!pathname || !target) return false
  return pathname === target || pathname.startsWith(`${target}/`)
}

function pageHintForPath(pathname, role) {
  if (!pathname) return null
  if (pathname.startsWith('/app/doctor-dashboard')) {
    return step(
      'Doctor desk',
      role === 'doctor'
        ? 'Select the next scheduled patient — AI briefing loads automatically'
        : 'Preview patient workspace and AI briefing',
      null,
      { icon: '🖥️', ai: true },
    )
  }
  if (pathname.startsWith('/app/health-interviews/') && !pathname.endsWith('/new')) {
    return step(
      'Intake detail',
      ['admin', 'navigator'].includes(role)
        ? 'Care Agent can route lifestyle → department → doctor in one run'
        : 'Review lifestyle score and specialist recommendation',
      null,
      { icon: '🩺', ai: true },
    )
  }
  if (pathname.startsWith('/app/prescriptions/new')) {
    return step(
      'New prescription',
      'Upload a scanned Rx photo — Gemini/Groq OCR fills medicine rows',
      null,
      { icon: '📷', ai: true },
    )
  }
  if (pathname.startsWith('/app/reports')) {
    return step(
      'Lab reports',
      'Upload lab PDF/image — AI extracts tests and flags unavailable items',
      null,
      { icon: '🧪', ai: true },
    )
  }
  if (pathname.startsWith('/app/analytics')) {
    return step(
      'Analytics',
      'Use suggested actions below to jump to bottlenecks (fees, stock, reminders)',
      null,
      { icon: '📊', ai: true },
    )
  }
  if (pathname.startsWith('/app/guest-bookings')) {
    return step(
      'Guest bookings',
      'Confirm new requests — match department to available doctors',
      null,
      { icon: '📝', ai: true },
    )
  }
  return null
}

function inPageActionForPath(pathname, role, ctx = {}) {
  if (pathname.startsWith('/app/doctor-dashboard')) {
    if (ctx.draft_rx_id) {
      return step(
        'Issue draft prescription',
        'Finish and issue the draft Rx — medicine reminders auto-create',
        `/app/prescriptions/${ctx.draft_rx_id}`,
        { icon: '💊', ai: true, priority: 10 },
      )
    }
    return step(
      'Work the schedule',
      'Pick a patient from today\'s list, mark visit complete, then issue Rx',
      null,
      { icon: '✅', ai: true, priority: 9 },
    )
  }
  if (pathname.startsWith('/app/appointments')) {
    if (role === 'patient' && ctx.revisit_count > 0) {
      return step(
        'Book your revisit',
        'Your doctor suggested a follow-up date — book the next slot',
        '/app/appointments/book',
        { icon: '📅', priority: 10 },
      )
    }
    if (role === 'doctor') {
      return step(
        'Complete today\'s visits',
        'Mark attended → continue to Rx from the visit modal',
        null,
        { icon: '🏥', ai: true, priority: 9 },
      )
    }
    return step(
      'Manage queue',
      'Use calendar or queue view for today\'s waiting patients',
      null,
      { icon: '📅', priority: 8 },
    )
  }
  if (pathname.startsWith('/app/health-interviews')) {
    if (['admin', 'navigator'].includes(role)) {
      return step(
        'Run Care Agent',
        'Open a submitted intake and let AI assign the best doctor',
        null,
        { icon: '🤖', ai: true, priority: 10 },
      )
    }
    return step(
      'Complete symptom intake',
      'Submit symptoms — AI suggests specialist and booking slot',
      '/app/health-interviews/new',
      { icon: '📋', ai: true, priority: 9 },
    )
  }
  if (pathname.startsWith('/app/payments')) {
    return step(
      'Settle pending bills',
      'Pay doctor fee or medicine fee — download invoice PDF after payment',
      null,
      { icon: '💳', priority: 9 },
    )
  }
  if (pathname.startsWith('/app/pharmacy')) {
    return step(
      'Dispense issued Rx',
      'Mark medicines as given — creates pharmacy fee for patient',
      null,
      { icon: '⚗️', priority: 9 },
    )
  }
  if (pathname.startsWith('/app/follow-ups')) {
    return step(
      'Medicine reminders',
      'Mark reminders done as patient takes each medicine',
      null,
      { icon: '⏰', priority: 8 },
    )
  }
  return null
}

async function secondaryActionsForUser(actor, pathname) {
  const actions = []
  const role = actor.role

  if (['admin', 'navigator'].includes(role)) {
    actions.push(
      step('Analytics', 'Spot revenue and queue trends', '/app/analytics', { icon: '📊', priority: 3 }),
    )
    if (!pathname?.startsWith('/app/health-interviews')) {
      actions.push(
        step('Symptom forms', 'AI routing for new intakes', '/app/health-interviews', {
          icon: '🩺',
          ai: true,
          priority: 2,
        }),
      )
    }
  }

  if (role === 'doctor') {
    actions.push(
      step('Upload lab (referral)', 'Prior labs unlock after referral', '/app/reports', {
        icon: '🧪',
        priority: 2,
      }),
    )
  }

  if (role === 'patient') {
    actions.push(
      step('Care journey', 'Download symptom-grouped care report PDF', '/app/journey', {
        icon: '🛤️',
        priority: 2,
      }),
    )
    if (!pathname?.startsWith('/app/follow-ups')) {
      actions.push(
        step('Reminders', 'Medicine and revisit reminders', '/app/follow-ups', { icon: '⏰', priority: 1 }),
      )
    }
  }

  return actions.slice(0, 3)
}

function patientStepFromProgress(progress, latestInterviewId) {
  const key = progress?.current_key || 'booked'
  const allDone = progress?.percent >= 100
  if (allDone) {
    return step('View your care journey', 'Download your care report PDF', '/app/journey', {
      icon: '🛤️',
    })
  }
  const map = {
    booked: step(
      'Book your doctor visit',
      'Upload symptoms or scan a prior Rx/lab — AI suggests the right specialist',
      latestInterviewId
        ? `/app/health-interviews/${latestInterviewId}/suggest-book`
        : '/app/health-interviews/new',
      { icon: '📅', ai: true, priority: 10 },
    ),
    visit: step(
      'Attend your scheduled visit',
      'Check queue time and visit details',
      '/app/appointments',
      { icon: '🏥', priority: 9 },
    ),
    rx: step(
      'View your prescription',
      'See medicines issued after your visit',
      '/app/prescriptions',
      { icon: '💊', ai: true, priority: 8 },
    ),
    paid: step(
      'Pay your bill',
      'Doctor fee and medicine fee — invoice PDF available',
      '/app/payments',
      { icon: '💳', priority: 7 },
    ),
  }
  return map[key] || map.booked
}

async function resolvePatientId(actor, patientId) {
  if (actor.role === 'patient') {
    const mine = await Patient.findOne({ user_id: actor._id })
    return mine?._id?.toString() || null
  }
  if (patientId && mongoose.isValidObjectId(patientId)) return patientId
  return null
}

async function nextStepForPatient(actor, patientId) {
  const pid = await resolvePatientId(actor, patientId)
  if (!pid) return step('Complete your profile', 'Contact clinic admin to link your patient record', '/app/home')

  const [progress, latestInterview, openReminders] = await Promise.all([
    careProgressForPatient(pid),
    HealthInterview.findOne({ patient_id: pid }).sort({ created_at: -1 }).select('_id'),
    FollowUp.countDocuments({ patient_id: pid, status: 'scheduled' }),
  ])

  if (openReminders > 0 && (progress?.current_key === 'paid' || progress?.percent >= 75)) {
    return {
      ...step(
        'Medicine reminders due',
        `${openReminders} reminder(s) — mark taken or snooze`,
        '/app/follow-ups',
        { icon: '⏰', ai: true, priority: 11 },
      ),
      care_progress: progress,
    }
  }

  const next = patientStepFromProgress(progress, latestInterview?._id?.toString())
  return { ...next, care_progress: progress }
}

async function nextStepForDoctor(actor) {
  const doctor = await Doctor.findOne({ user_id: actor._id })
  if (!doctor) {
    return step('Open visits', 'View today\'s appointment calendar', '/app/appointments', { icon: '📅' })
  }

  const todayStart = startOfDay()
  const todayEnd = endOfDay()
  const now = new Date()

  const [nextAppt, pendingComplete, unassignedIntakes, draftRx] = await Promise.all([
    Appointment.findOne({
      doctor_id: doctor._id,
      status: 'scheduled',
      scheduled_at: { $gte: now },
    })
      .sort({ scheduled_at: 1 })
      .populate('patient_id', 'full_name'),
    Appointment.countDocuments({
      doctor_id: doctor._id,
      status: 'scheduled',
      scheduled_at: { $gte: todayStart, $lt: todayEnd },
    }),
    HealthInterview.countDocuments({
      status: { $in: ['submitted', 'reviewed'] },
      created_at: { $gte: new Date(Date.now() - 7 * 86400000) },
    }),
    Prescription.findOne({ doctor_id: doctor._id, status: 'draft' }).sort({ updated_at: -1 }).select('_id patient_id'),
  ])

  if (draftRx) {
    return step(
      'Issue draft prescription',
      'Finish the draft Rx from your last visit — reminders auto-create on issue',
      `/app/prescriptions/${draftRx._id}`,
      { icon: '💊', ai: true, priority: 11 },
    )
  }

  if (nextAppt) {
    const name = nextAppt.patient_id?.full_name || 'patient'
    return step(
      `Next visit: ${name}`,
      `Scheduled ${new Date(nextAppt.scheduled_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} — open desk for AI briefing`,
      `/app/doctor-dashboard`,
      { icon: '🖥️', ai: true, priority: 10 },
    )
  }

  if (pendingComplete > 0) {
    return step(
      'Complete today\'s visits',
      `${pendingComplete} scheduled today — mark complete and issue Rx`,
      '/app/appointments',
      { icon: '✅', ai: true, priority: 9 },
    )
  }

  if (unassignedIntakes > 0) {
    return step(
      'Review new symptom forms',
      `${unassignedIntakes} recent intakes — AI routing available`,
      '/app/health-interviews',
      { icon: '🩺', ai: true, priority: 8 },
    )
  }

  return step('Open doctor desk', 'Patient workspace with AI care briefing', '/app/doctor-dashboard', {
    icon: '🖥️',
    ai: true,
  })
}

async function nextStepForMedical() {
  const issued = await Prescription.countDocuments({ status: 'issued' })
  if (issued > 0) {
    return step(
      'Dispense medicines',
      `${issued} prescription(s) ready to give — creates medicine fee`,
      '/app/pharmacy',
      { icon: '⚗️', priority: 10 },
    )
  }
  return step('Pharmacy desk', 'Check inventory and pending orders', '/app/pharmacy', { icon: '⚗️' })
}

async function nextStepForAdmin() {
  const todayStart = startOfDay()
  const todayEnd = endOfDay()
  const [
    newGuestBookings,
    newContactEnquiries,
    pendingFees,
    waitingCount,
    issuedIds,
    lowStockCount,
    pendingAssignments,
  ] = await Promise.all([
    GuestBookingRequest.countDocuments({ status: 'new' }),
    ContactEnquiry.countDocuments({ status: 'new' }),
    Payment.countDocuments({ status: 'pending' }),
    Appointment.countDocuments({
      status: 'scheduled',
      scheduled_at: { $gte: todayStart, $lt: todayEnd },
    }),
    Prescription.find({ status: 'issued' }).select('_id').limit(50).lean(),
    PharmacyMedicine.countDocuments({
      $expr: { $lte: ['$stock_qty', { $ifNull: ['$reorder_level', 10] }] },
    }),
    Assignment.countDocuments({ status: 'active' }),
  ])

  const fulfilledForIssued = issuedIds.length
    ? await PharmacyOrder.countDocuments({
        prescription_id: { $in: issuedIds.map((row) => row._id) },
        status: { $in: ['fulfilled', 'completed', 'dispensed'] },
      })
    : 0
  const readyToGive = Math.max(0, issuedIds.length - fulfilledForIssued)

  if (newGuestBookings > 0) {
    return step(
      'Confirm guest bookings',
      `${newGuestBookings} new request(s) — assign doctor & slot`,
      '/app/guest-bookings',
      { icon: '📝', priority: 10 },
    )
  }
  if (newContactEnquiries > 0) {
    return step(
      'Reply to contact enquiries',
      `${newContactEnquiries} new message(s)`,
      '/app/contact-enquiries',
      { icon: '✉️', priority: 9 },
    )
  }
  if (pendingFees > 0) {
    return step(
      'Collect pending payments',
      `${pendingFees} unpaid bill(s)`,
      '/app/payments',
      { icon: '💳', priority: 8 },
    )
  }
  if (waitingCount > 0) {
    return step(
      'Manage waiting queue',
      `${waitingCount} patient(s) waiting today`,
      '/app/appointments',
      { icon: '📅', priority: 7 },
    )
  }
  if (readyToGive > 0) {
    return step(
      'Pharmacy: ready to give',
      `${readyToGive} Rx awaiting dispense`,
      '/app/pharmacy',
      { icon: '💊', priority: 6 },
    )
  }
  if (lowStockCount > 0) {
    return step(
      'Restock pharmacy',
      `${lowStockCount} medicine(s) below reorder level`,
      '/app/pharmacy',
      { icon: '📦', priority: 5 },
    )
  }

  if (pendingAssignments > 0) {
    return step(
      'Run Care Agent on intakes',
      'AI lifestyle + specialist routing for new patients',
      '/app/health-interviews',
      { icon: '🤖', ai: true, priority: 4 },
    )
  }

  return step('Today board', 'Operational overview — fees, queue, stock', '/app/home', { icon: '📊' })
}

/** Role-aware “do this next” for easy navigation across the app. */
export async function nextStepForUser(actor, { patientId, pathname } = {}) {
  let next_step = null
  let care_progress = null
  let ctx = {}

  if (actor.role === 'patient') {
    const result = await nextStepForPatient(actor, patientId)
    const { care_progress: cp, ...next } = result
    next_step = next
    care_progress = cp || null
    if (pathname?.startsWith('/app/appointments')) {
      const pid = await resolvePatientId(actor, patientId)
      if (pid) {
        ctx.revisit_count = await Appointment.countDocuments({
          patient_id: pid,
          status: 'completed',
          suggested_revisit_on: { $ne: null },
        })
      }
    }
  } else if (actor.role === 'doctor') {
    next_step = await nextStepForDoctor(actor)
    if (pathname?.startsWith('/app/doctor-dashboard')) {
      const doctor = await Doctor.findOne({ user_id: actor._id })
      if (doctor) {
        const draft = await Prescription.findOne({ doctor_id: doctor._id, status: 'draft' })
          .sort({ updated_at: -1 })
          .select('_id')
        if (draft) ctx.draft_rx_id = draft._id.toString()
      }
    }
  } else if (actor.role === 'medical') {
    next_step = await nextStepForMedical()
  } else if (['admin', 'navigator'].includes(actor.role)) {
    next_step = await nextStepForAdmin()
  } else {
    next_step = step('Home', 'Open your dashboard', '/app/home')
  }

  const page_hint = pageHintForPath(pathname, actor.role)
  const onTargetPage = pathMatches(pathname, next_step?.to)
  const in_page_action = onTargetPage ? inPageActionForPath(pathname, actor.role, ctx) : null
  const secondary_actions = pathname ? await secondaryActionsForUser(actor, pathname) : []

  return {
    next_step,
    care_progress,
    page_hint,
    in_page_action,
    secondary_actions,
    on_target_page: onTargetPage,
  }
}

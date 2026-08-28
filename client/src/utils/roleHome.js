/** Always-visible top links - ordered by role priority (first = start here). */
export function homePathForRole(role) {
  if (role === 'doctor') return '/app/doctor-dashboard'
  if (role === 'medical') return '/app/pharmacy'
  return '/app/home'
}

/**
 * Primary nav by priority for each role.
 * Patient: feel sick → book → visit → meds → pay
 * Doctor: desk → today's visits → Rx → patients → intake
 * Medical: give meds → Rx list → patients
 * Admin: today board → people → visits → money → doctors
 */
export function primaryNavForRole(role) {
  if (role === 'patient') {
    return [
      { to: '/app/home', label: 'Home' },
      { to: '/app/health-interviews', label: 'Symptoms' },
      { to: '/app/appointments', label: 'Visits' },
      { to: '/app/prescriptions', label: 'Medicines' },
      { to: '/app/payments', label: 'Payments' },
    ]
  }

  if (role === 'doctor') {
    return [
      { to: '/app/doctor-dashboard', label: 'Doctor desk' },
      { to: '/app/appointments', label: 'Visits' },
      { to: '/app/prescriptions', label: 'Medicines' },
      { to: '/app/payments', label: 'Payments' },
      { to: '/app/patients', label: 'Patients' },
      { to: '/app/health-interviews', label: 'Symptoms' },
    ]
  }

  if (role === 'medical') {
    return [
      { to: '/app/pharmacy', label: 'Pharmacy' },
      { to: '/app/prescriptions', label: 'Prescriptions' },
      { to: '/app/payments', label: 'Payments' },
      { to: '/app/patients', label: 'Patients' },
      { to: '/app/health-interviews', label: 'Symptoms' },
    ]
  }

  // admin / navigator - Today board first
  return [
    { to: '/app/home', label: 'Today board' },
    { to: '/app/patients', label: 'Patients' },
    { to: '/app/appointments', label: 'Visits' },
    { to: '/app/payments', label: 'Payments' },
    { to: '/app/doctors', label: 'Doctors' },
  ]
}

export function moreNavForRole(role) {
  if (role === 'patient') {
    return [
      { to: '/app/journey', label: 'My journey' },
      { to: '/app/reports', label: 'Lab reports' },
      { to: '/app/pharmacy', label: 'Order medicines' },
      { to: '/app/doctors', label: 'Find a doctor' },
      { to: '/app/follow-ups', label: 'Reminders' },
      { to: '/app/notifications', label: 'Messages' },
      { to: '/app/analytics', label: 'Analytics' },
    ]
  }

  if (role === 'doctor') {
    return [
      { to: '/app/reports', label: 'Reports' },
      { to: '/app/journey', label: 'Patient journey' },
      { to: '/app/home', label: 'Quick actions' },
      { to: '/app/ai-lab', label: 'AI scoreboard' },
      { to: '/app/follow-ups', label: 'Reminders' },
      { to: '/app/notifications', label: 'Messages' },
      { to: '/app/analytics', label: 'Analytics' },
    ]
  }

  if (role === 'medical') {
    return [
      { to: '/app/home', label: 'Home' },
      { to: '/app/payments', label: 'Payments' },
      { to: '/app/notifications', label: 'Messages' },
      { to: '/app/follow-ups', label: 'Reminders' },
    ]
  }

  return [
    { to: '/app/contact-enquiries', label: 'Contact enquiries' },
    { to: '/app/guest-bookings', label: 'Guest bookings' },
    { to: '/app/pharmacy', label: 'Pharmacy' },
    { to: '/app/prescriptions', label: 'Prescriptions' },
    { to: '/app/reports', label: 'Reports' },
    { to: '/app/health-interviews', label: 'Symptom forms' },
    { to: '/app/journey', label: 'Patient journey' },
    { to: '/app/doctor-dashboard', label: 'Doctor desk' },
    { to: '/app/ai-lab', label: 'AI scoreboard' },
    { to: '/app/follow-ups', label: 'Reminders' },
    { to: '/app/notifications', label: 'Messages' },
    { to: '/app/analytics', label: 'Analytics' },
    { to: '/app/integration', label: 'System status' },
  ]
}

export function homeCardsForRole(role) {
  if (role === 'patient') {
    return [
      {
        to: '/app/health-interviews/new',
        title: 'Tell your symptoms',
        hint: 'Submit → Suggested doctors & book',
        primary: true,
      },
      {
        to: '/app/health-interviews',
        title: 'My symptoms',
        hint: 'Suggest & book, or Doctor booked',
      },
      { to: '/app/appointments', title: 'My visits', hint: 'Calendar · queue · Reschedule' },
      { to: '/app/prescriptions', title: 'My medicines', hint: 'See prescriptions' },
      { to: '/app/payments', title: 'Pay bills', hint: 'Doctor fee + Medicine fee + invoice PDF' },
      { to: '/app/journey', title: 'Care report & journey', hint: 'PDF grouped by your symptoms' },
      { to: '/app/reports', title: 'Upload lab reports', hint: 'PDF & images - notifies clinic' },
      { to: '/app/pharmacy', title: 'Order medicines', hint: 'Only from your prescription' },
      { to: '/app/notifications', title: 'Messages', hint: 'Alerts and reminders' },
    ]
  }

  if (role === 'doctor') {
    return [
      {
        to: '/app/doctor-dashboard',
        title: 'Open doctor desk',
        hint: 'Patient symptoms, details, and AI briefing',
        primary: true,
      },
      {
        to: '/app/appointments',
        title: 'Visits - Complete + Issue Rx',
        hint: 'Calendar · queue · suggest another doctor',
      },
      {
        to: '/app/prescriptions/new',
        title: 'Write or upload Rx',
        hint: 'Form or scan/PDF/DOC - extract exact content',
      },
      { to: '/app/patients', title: 'My patients', hint: 'Details + care report PDF' },
      { to: '/app/payments', title: 'Collect payments', hint: 'Mark received · send reminders' },
      {
        to: '/app/reports',
        title: 'Lab reports',
        hint: 'Prior doctors’ labs only if you were referred',
      },
      { to: '/app/health-interviews', title: 'Symptom forms', hint: 'Review intake' },
    ]
  }

  if (role === 'medical') {
    return [
      {
        to: '/app/pharmacy',
        title: 'Pharmacy desk',
        hint: 'Give medicines → creates Medicine fee',
        primary: true,
      },
      { to: '/app/prescriptions', title: 'Prescriptions', hint: 'Issued Rx ready to give' },
      { to: '/app/payments', title: 'Medicine fees', hint: 'Collect at desk · mark received' },
      { to: '/app/patients', title: 'Patients', hint: 'Find a patient' },
      {
        to: '/app/health-interviews',
        title: 'Symptoms (view only)',
        hint: 'Read intake - cannot create or book',
      },
    ]
  }

  return [
    {
      to: '/app/home',
      title: 'Today board',
      hint: 'Pending fees · low stock · unread · queue',
      primary: true,
    },
    { to: '/app/patients', title: 'Patients', hint: 'Records + care report PDF' },
    { to: '/app/appointments', title: 'Visits', hint: 'Calendar & waiting queue' },
    { to: '/app/payments', title: 'Payments', hint: 'Doctor fee and Medicine fee' },
    { to: '/app/doctors/new', title: 'Add a doctor', hint: 'Create login email and password' },
    {
      to: '/app/reports',
      title: 'Reports & scanned Rx',
      hint: 'Lab images + manual prescription upload',
    },
    { to: '/app/pharmacy', title: 'Pharmacy', hint: 'Inventory and orders' },
    { to: '/app/analytics', title: 'Analytics', hint: 'Charts & operational numbers' },
  ]
}

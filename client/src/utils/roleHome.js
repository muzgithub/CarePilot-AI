/** Landing page after login — matches original CarePilot roleHome. */
export function homePathForRole(role) {
  if (role === 'doctor') return '/app/doctor-dashboard'
  if (role === 'medical') return '/app/pharmacy'
  return '/app/home'
}

/** Always-visible top links */
export function primaryNavForRole(role) {
  if (role === 'patient') {
    return [
      { to: '/app/home', label: 'Home' },
      { to: '/app/health-interviews', label: 'Symptoms' },
      { to: '/app/appointments', label: 'Visits' },
      { to: '/app/prescriptions', label: 'Medicines' },
    ]
  }

  if (role === 'doctor') {
    return [
      { to: '/app/doctor-dashboard', label: 'My desk' },
      { to: '/app/patients', label: 'Patients' },
      { to: '/app/appointments', label: 'Visits' },
      { to: '/app/prescriptions', label: 'Medicines' },
    ]
  }

  if (role === 'medical') {
    return [
      { to: '/app/pharmacy', label: 'Medicines desk' },
      { to: '/app/patients', label: 'Patients' },
    ]
  }

  return [
    { to: '/app/home', label: 'Home' },
    { to: '/app/patients', label: 'Patients' },
    { to: '/app/doctors', label: 'Doctors' },
    { to: '/app/appointments', label: 'Visits' },
  ]
}

export function moreNavForRole(role) {
  if (role === 'patient') {
    return [
      { to: '/app/doctors', label: 'Find a doctor' },
      { to: '/app/pharmacy', label: 'Order medicines' },
      { to: '/app/reports', label: 'Lab reports' },
      { to: '/app/payments', label: 'Payments' },
      { to: '/app/follow-ups', label: 'Reminders' },
      { to: '/app/journey', label: 'My journey' },
      { to: '/app/notifications', label: 'Messages' },
      { to: '/app/dashboard', label: 'Overview' },
    ]
  }

  if (role === 'doctor') {
    return [
      { to: '/app/health-interviews', label: 'Symptom forms' },
      { to: '/app/ai-lab', label: 'AI scoreboard' },
      { to: '/app/reports', label: 'Reports' },
      { to: '/app/follow-ups', label: 'Reminders' },
      { to: '/app/notifications', label: 'Messages' },
      { to: '/app/dashboard', label: 'Overview' },
      { to: '/app/home', label: 'Quick actions' },
    ]
  }

  if (role === 'medical') {
    return [
      { to: '/app/health-interviews', label: 'Symptom forms' },
      { to: '/app/prescriptions', label: 'All prescriptions' },
      { to: '/app/notifications', label: 'Messages' },
      { to: '/app/home', label: 'Home' },
    ]
  }

  return [
    { to: '/app/doctor-dashboard', label: 'Doctor desk' },
    { to: '/app/health-interviews', label: 'Symptom forms' },
    { to: '/app/ai-lab', label: 'AI scoreboard' },
    { to: '/app/prescriptions', label: 'Prescriptions' },
    { to: '/app/pharmacy', label: 'Pharmacy' },
    { to: '/app/reports', label: 'Reports' },
    { to: '/app/payments', label: 'Payments' },
    { to: '/app/follow-ups', label: 'Reminders' },
    { to: '/app/journey', label: 'Patient journey' },
    { to: '/app/notifications', label: 'Messages' },
    { to: '/app/analytics', label: 'Analytics' },
    { to: '/app/integration', label: 'System status' },
    { to: '/app/dashboard', label: 'Charts / overview' },
  ]
}

export function homeCardsForRole(role) {
  if (role === 'patient') {
    return [
      {
        to: '/app/health-interviews/new',
        title: 'Tell your symptoms',
        hint: 'Start here — describe how you feel',
        primary: true,
      },
      { to: '/app/appointments/book', title: 'Book a visit', hint: 'Choose a doctor and time' },
      { to: '/app/prescriptions', title: 'My medicines', hint: 'See prescriptions and order them' },
      { to: '/app/pharmacy', title: 'Order medicines', hint: 'Only from your prescription' },
      { to: '/app/reports', title: 'Upload reports', hint: 'Share lab or scan files' },
      { to: '/app/payments', title: 'Pay bills', hint: 'Pay for visits or medicine orders' },
      { to: '/app/journey', title: 'My health journey', hint: 'See your care timeline' },
      { to: '/app/notifications', title: 'Messages', hint: 'Alerts and reminders' },
    ]
  }

  if (role === 'doctor') {
    return [
      {
        to: '/app/doctor-dashboard',
        title: 'Open my desk',
        hint: 'Assigned patients and today’s visits',
        primary: true,
      },
      { to: '/app/appointments', title: 'Mark visits', hint: 'Patient attended, notes, revisit date' },
      {
        to: '/app/prescriptions/new',
        title: 'Write a prescription',
        hint: 'Choose pharmacy medicines and quantity',
      },
      { to: '/app/patients', title: 'My patients', hint: 'Only patients assigned to you' },
      { to: '/app/reports', title: 'Reports', hint: 'View patient uploads' },
      { to: '/app/health-interviews', title: 'Symptom forms', hint: 'Review patient interviews' },
    ]
  }

  if (role === 'medical') {
    return [
      {
        to: '/app/pharmacy',
        title: 'Medicines desk',
        hint: 'See who needs medicines and give them',
        primary: true,
      },
      { to: '/app/patients', title: 'Patients', hint: 'Find a patient' },
    ]
  }

  return [
    {
      to: '/app/doctors/new',
      title: 'Add a doctor',
      hint: 'Create login email and password',
      primary: true,
    },
    { to: '/app/patients', title: 'Patients', hint: 'View and manage patient records' },
    { to: '/app/health-interviews', title: 'Symptom forms', hint: 'Review and assign a doctor' },
    { to: '/app/ai-lab', title: 'AI scoreboard', hint: 'Gemini vs rules routing accuracy' },
    { to: '/app/appointments', title: 'Visits', hint: 'All bookings and statuses' },
    { to: '/app/pharmacy', title: 'Pharmacy', hint: 'Stock requests, inventory, and orders' },
    { to: '/app/analytics', title: 'Analytics', hint: 'Simple hospital numbers' },
  ]
}

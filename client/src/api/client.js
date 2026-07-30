import axios from 'axios'

const TOKEN_KEY = 'carepilot_token'

const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || '',
  headers: {
    Accept: 'application/json',
    'Content-Type': 'application/json',
  },
})

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY)
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token)
  } else {
    localStorage.removeItem(TOKEN_KEY)
  }
}

export async function fetchHealth() {
  const { data } = await api.get('/api/health')
  return data
}

export async function loginRequest(email, password) {
  const { data } = await api.post('/api/auth/login', { email, password })
  return data
}

export async function registerPatientRequest(payload) {
  const { data } = await api.post('/api/auth/register', payload)
  return data
}

export async function logoutRequest() {
  const { data } = await api.post('/api/auth/logout')
  return data
}

export async function meRequest() {
  const { data } = await api.get('/api/auth/me')
  return data
}

export async function forgotPasswordRequest(email) {
  const { data } = await api.post('/api/auth/forgot-password', { email })
  return data
}

export async function resetPasswordRequest(token, password) {
  const { data } = await api.post('/api/auth/reset-password', { token, password })
  return data
}

export async function fetchPatients({ search = '', page = 1, perPage = 10 } = {}) {
  const { data } = await api.get('/api/patients', {
    params: { search, page, per_page: perPage },
  })
  return data
}

export async function fetchPatient(id) {
  const { data } = await api.get(`/api/patients/${id}`)
  return data
}

export async function createPatient(payload) {
  const { data } = await api.post('/api/patients', payload)
  return data
}

export async function updatePatient(id, payload) {
  const { data } = await api.put(`/api/patients/${id}`, payload)
  return data
}

export async function deletePatient(id) {
  const { data } = await api.delete(`/api/patients/${id}`)
  return data
}

export async function fetchDoctors({ search = '', page = 1, perPage = 10 } = {}) {
  const { data } = await api.get('/api/doctors', {
    params: { search, page, per_page: perPage },
  })
  return data
}

export async function fetchDoctor(id) {
  const { data } = await api.get(`/api/doctors/${id}`)
  return data
}

export async function createDoctor(payload) {
  const { data } = await api.post('/api/doctors', payload)
  return data
}

export async function updateDoctor(id, payload) {
  const { data } = await api.put(`/api/doctors/${id}`, payload)
  return data
}

export async function deleteDoctor(id) {
  const { data } = await api.delete(`/api/doctors/${id}`)
  return data
}

export async function updateDoctorWorkingHours(id, workingHours) {
  const { data } = await api.put(`/api/doctors/${id}/working-hours`, {
    working_hours: workingHours,
  })
  return data
}

export async function fetchHealthInterviews({ patientId, page = 1, perPage = 10 } = {}) {
  const { data } = await api.get('/api/health-interviews', {
    params: {
      page,
      per_page: perPage,
      ...(patientId ? { patient_id: patientId } : {}),
    },
  })
  return data
}

export async function fetchHealthInterview(id) {
  const { data } = await api.get(`/api/health-interviews/${id}`)
  return data
}

export async function createHealthInterview(payload) {
  const { data } = await api.post('/api/health-interviews', payload)
  return data
}

export async function analyzeLifestyle(interviewId) {
  const { data } = await api.post(`/api/health-interviews/${interviewId}/lifestyle-analysis`)
  return data
}

export async function fetchLifestyleAnalysis(interviewId) {
  const { data } = await api.get(`/api/health-interviews/${interviewId}/lifestyle-analysis`)
  return data
}

export async function recommendSpecialist(interviewId) {
  const { data } = await api.post(
    `/api/health-interviews/${interviewId}/specialist-recommendation`,
  )
  return data
}

export async function fetchSpecialistRecommendation(interviewId) {
  const { data } = await api.get(
    `/api/health-interviews/${interviewId}/specialist-recommendation`,
  )
  return data
}

export async function runCareNavigationAgent(interviewId, payload = {}) {
  const { data } = await api.post(`/api/ai/care-agent/interviews/${interviewId}/run`, payload)
  return data
}

export async function runRoutingEval(payload = {}) {
  const { data } = await api.post('/api/ai/routing-eval', payload)
  return data
}

export async function fetchRoutingEvalCases() {
  const { data } = await api.get('/api/ai/routing-eval/cases')
  return data
}

export async function fetchAssignmentSuggestions(interviewId) {
  const { data } = await api.get(`/api/assignments/suggestions/${interviewId}`)
  return data
}

export async function createAssignment(payload) {
  const { data } = await api.post('/api/assignments', payload)
  return data
}

export async function fetchMyAssignment() {
  const { data } = await api.get('/api/assignments/mine')
  return data
}

export async function fetchAppointmentSlots(doctorId, date) {
  const { data } = await api.get('/api/appointments/slots', {
    params: { doctor_id: doctorId, date },
  })
  return data
}

export async function fetchAppointments(params = {}) {
  const { data } = await api.get('/api/appointments', {
    params: {
      page: params.page || 1,
      per_page: params.perPage || 10,
      ...(params.patientId ? { patient_id: params.patientId } : {}),
      ...(params.doctorId ? { doctor_id: params.doctorId } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.date ? { date: params.date } : {}),
    },
  })
  return data
}

export async function bookAppointment(payload) {
  const { data } = await api.post('/api/appointments', payload)
  return data
}

export async function cancelAppointment(id) {
  const { data } = await api.post(`/api/appointments/${id}/cancel`)
  return data
}

export async function completeAppointment(id, payload = {}) {
  const { data } = await api.post(`/api/appointments/${id}/complete`, payload)
  return data
}

export async function rewriteAppointmentDiscussion(id, payload) {
  const { data } = await api.post(`/api/appointments/${id}/rewrite-discussion`, payload)
  return data
}

export async function saveAppointmentVisitNotes(id, payload) {
  const { data } = await api.post(`/api/appointments/${id}/visit-notes`, payload)
  return data
}

export async function markAppointmentNoShow(id) {
  const { data } = await api.post(`/api/appointments/${id}/no-show`)
  return data
}

export async function fetchDoctorDashboard(doctorId) {
  const { data } = await api.get('/api/doctor-dashboard', {
    params: doctorId ? { doctor_id: doctorId } : {},
  })
  return data
}

export async function fetchDoctorPatientWorkspace(patientId, doctorId) {
  const { data } = await api.get('/api/doctor-dashboard/patient-workspace', {
    params: {
      patient_id: patientId,
      ...(doctorId ? { doctor_id: doctorId } : {}),
    },
  })
  return data
}

export async function regenerateDoctorBriefing(patientId, doctorId) {
  const { data } = await api.post('/api/doctor-dashboard/patient-workspace/briefing', {
    patient_id: patientId,
    ...(doctorId ? { doctor_id: doctorId } : {}),
  })
  return data
}

export async function fetchPrescriptions(params = {}) {
  const { data } = await api.get('/api/prescriptions', {
    params: {
      page: params.page || 1,
      per_page: params.perPage || 10,
      ...(params.patientId ? { patient_id: params.patientId } : {}),
      ...(params.doctorId ? { doctor_id: params.doctorId } : {}),
      ...(params.status ? { status: params.status } : {}),
    },
  })
  return data
}

export async function fetchPrescription(id) {
  const { data } = await api.get(`/api/prescriptions/${id}`)
  return data
}

export async function createPrescription(payload) {
  const { data } = await api.post('/api/prescriptions', payload)
  return data
}

export async function updatePrescription(id, payload) {
  const { data } = await api.put(`/api/prescriptions/${id}`, payload)
  return data
}

export async function issuePrescription(id) {
  const { data } = await api.post(`/api/prescriptions/${id}/issue`)
  return data
}

export async function cancelPrescription(id) {
  const { data } = await api.post(`/api/prescriptions/${id}/cancel`)
  return data
}

export async function explainPrescription(id) {
  const { data } = await api.post(`/api/prescriptions/${id}/explain`)
  return data
}

export async function fetchPharmacyMedicines(params = {}) {
  const { data } = await api.get('/api/pharmacy/medicines', {
    params: {
      page: params.page || 1,
      per_page: params.perPage || 20,
      ...(params.q ? { q: params.q } : {}),
      ...(params.active !== undefined && params.active !== '' ? { active: params.active } : {}),
      ...(params.lowStock ? { low_stock: 1 } : {}),
    },
  })
  return data
}

export async function fetchPharmacyOrderable(prescriptionId) {
  const { data } = await api.get('/api/pharmacy/orderable', {
    params: prescriptionId ? { prescription_id: prescriptionId } : {},
  })
  return data
}

export async function createPharmacyMedicine(payload) {
  const { data } = await api.post('/api/pharmacy/medicines', payload)
  return data
}

export async function adjustPharmacyStock(id, payload) {
  const { data } = await api.post(`/api/pharmacy/medicines/${id}/adjust-stock`, payload)
  return data
}

export async function fetchPharmacyStock() {
  const { data } = await api.get('/api/pharmacy/stock')
  return data
}

export async function fetchPharmacyOrders(params = {}) {
  const { data } = await api.get('/api/pharmacy/orders', {
    params: {
      page: params.page || 1,
      per_page: params.perPage || 10,
      ...(params.status ? { status: params.status } : {}),
      ...(params.patientId ? { patient_id: params.patientId } : {}),
    },
  })
  return data
}

export async function createPharmacyOrder(payload) {
  const { data } = await api.post('/api/pharmacy/orders', payload)
  return data
}

export async function fulfillPharmacyOrder(id) {
  const { data } = await api.post(`/api/pharmacy/orders/${id}/fulfill`)
  return data
}

export async function dispensePharmacyPrescription(payload) {
  const { data } = await api.post('/api/pharmacy/dispense', payload)
  return data
}

export async function fetchPharmacyDispenseStatus(params = {}) {
  const { data } = await api.get('/api/pharmacy/dispense-status', {
    params: {
      ...(params.patientId ? { patient_id: params.patientId } : {}),
      ...(params.dispenseStatus ? { dispense_status: params.dispenseStatus } : {}),
    },
  })
  return data
}

export async function fetchStockRequests(params = {}) {
  const { data } = await api.get('/api/pharmacy/stock-requests', {
    params: {
      page: params.page || 1,
      per_page: params.perPage || 20,
      ...(params.status ? { status: params.status } : {}),
    },
  })
  return data
}

export async function createStockRequest(payload) {
  const { data } = await api.post('/api/pharmacy/stock-requests', payload)
  return data
}

export async function approveStockRequest(id, payload = {}) {
  const { data } = await api.post(`/api/pharmacy/stock-requests/${id}/approve`, payload)
  return data
}

export async function rejectStockRequest(id, payload = {}) {
  const { data } = await api.post(`/api/pharmacy/stock-requests/${id}/reject`, payload)
  return data
}

export async function cancelStockRequest(id) {
  const { data } = await api.post(`/api/pharmacy/stock-requests/${id}/cancel`)
  return data
}

export async function cancelPharmacyOrder(id) {
  const { data } = await api.post(`/api/pharmacy/orders/${id}/cancel`)
  return data
}

export async function fetchPayments(params = {}) {
  const { data } = await api.get('/api/payments', {
    params: {
      page: params.page || 1,
      per_page: params.perPage || 10,
      ...(params.status ? { status: params.status } : {}),
      ...(params.method ? { method: params.method } : {}),
      ...(params.patientId ? { patient_id: params.patientId } : {}),
      ...(params.prescriptionId ? { prescription_id: params.prescriptionId } : {}),
    },
  })
  return data
}

export async function fetchPayableItems() {
  const { data } = await api.get('/api/payments/payable')
  return data
}

export async function simulatePayment(payload) {
  const { data } = await api.post('/api/payments/simulate', payload)
  return data
}

export async function fetchPayment(id) {
  const { data } = await api.get(`/api/payments/${id}`)
  return data
}

export async function fetchNotifications(params = {}) {
  const { data } = await api.get('/api/notifications', {
    params: {
      page: params.page || 1,
      per_page: params.perPage || 10,
      ...(params.channel ? { channel: params.channel } : {}),
      ...(params.unread ? { unread: 1 } : {}),
      ...(params.userId ? { user_id: params.userId } : {}),
    },
  })
  return data
}

export async function sendNotification(payload) {
  const { data } = await api.post('/api/notifications/send', payload)
  return data
}

export async function markNotificationRead(id) {
  const { data } = await api.post(`/api/notifications/${id}/read`)
  return data
}

export async function markAllNotificationsRead() {
  const { data } = await api.post('/api/notifications/read-all')
  return data
}

export async function fetchFollowUps(params = {}) {
  const { data } = await api.get('/api/follow-ups', {
    params: {
      page: params.page || 1,
      per_page: params.perPage || 10,
      ...(params.type ? { type: params.type } : {}),
      ...(params.status ? { status: params.status } : {}),
      ...(params.patientId ? { patient_id: params.patientId } : {}),
    },
  })
  return data
}

export async function fetchUpcomingFollowUps(hours = 48) {
  const { data } = await api.get('/api/follow-ups/upcoming', { params: { hours } })
  return data
}

export async function createFollowUp(payload) {
  const { data } = await api.post('/api/follow-ups', payload)
  return data
}

export async function generateMedicineReminders(prescriptionId) {
  const { data } = await api.post(`/api/follow-ups/from-prescription/${prescriptionId}`)
  return data
}

export async function generateAppointmentReminder(appointmentId) {
  const { data } = await api.post(`/api/follow-ups/from-appointment/${appointmentId}`)
  return data
}

export async function completeFollowUp(id) {
  const { data } = await api.post(`/api/follow-ups/${id}/complete`)
  return data
}

export async function cancelFollowUp(id) {
  const { data } = await api.post(`/api/follow-ups/${id}/cancel`)
  return data
}

export async function fetchReports({ patientId, page = 1, perPage = 10 } = {}) {
  const { data } = await api.get('/api/reports', {
    params: {
      page,
      per_page: perPage,
      ...(patientId ? { patient_id: patientId } : {}),
    },
  })
  return data
}

export async function fetchReport(id) {
  const { data } = await api.get(`/api/reports/${id}`)
  return data
}

export async function uploadReport({ patientId, title, file }) {
  const form = new FormData()
  form.append('patient_id', String(patientId))
  if (title) form.append('title', title)
  form.append('file', file)
  const { data } = await api.post('/api/reports', form)
  return data
}

export async function resummarizeReport(id) {
  const { data } = await api.post(`/api/reports/${id}/summarize`)
  return data
}

export async function fetchAnalytics(params = {}) {
  const { data } = await api.get('/api/analytics/report', {
    params: { days: params.days || 14 },
  })
  return data
}

export async function fetchDashboard() {
  const { data } = await api.get('/api/dashboard')
  return data
}

export async function fetchJourneyTimeline(patientId) {
  const { data } = await api.get('/api/journey', {
    params: patientId ? { patient_id: patientId } : {},
  })
  return data
}

export async function fetchIntegrationStatus() {
  const { data } = await api.get('/api/integration/status')
  return data
}

export default api

import { Navigate, Route, Routes } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import DemoTourOverlay from './components/DemoTourOverlay'
import ProtectedRoute from './components/ProtectedRoute'
import RoleHomeRedirect from './components/RoleHomeRedirect'
import { AuthProvider } from './context/AuthContext'
import { DemoTourProvider } from './context/DemoTourContext'
import AnalyticsPage from './pages/AnalyticsPage'
import AiLabPage from './pages/AiLabPage'
import AppointmentBookPage from './pages/AppointmentBookPage'
import AppointmentsPage from './pages/AppointmentsPage'
import ComingSoonPage from './pages/ComingSoonPage'
import DashboardPage from './pages/DashboardPage'
import DoctorDashboardPage from './pages/DoctorDashboardPage'
import DoctorFormPage from './pages/DoctorFormPage'
import DoctorsPage from './pages/DoctorsPage'
import FollowUpsPage from './pages/FollowUpsPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import HealthInterviewDetailPage from './pages/HealthInterviewDetailPage'
import HealthInterviewFormPage from './pages/HealthInterviewFormPage'
import HealthInterviewsPage from './pages/HealthInterviewsPage'
import IntegrationPage from './pages/IntegrationPage'
import JourneyTimelinePage from './pages/JourneyTimelinePage'
import LandingPage from './pages/LandingPage'
import LoginPage from './pages/LoginPage'
import NotificationsPage from './pages/NotificationsPage'
import PatientFormPage from './pages/PatientFormPage'
import PatientsPage from './pages/PatientsPage'
import PaymentSuccessPage from './pages/PaymentSuccessPage'
import PaymentsPage from './pages/PaymentsPage'
import PharmacyPage from './pages/PharmacyPage'
import PrescriptionFormPage from './pages/PrescriptionFormPage'
import PrescriptionsPage from './pages/PrescriptionsPage'
import RegisterPage from './pages/RegisterPage'
import ReportsPage from './pages/ReportsPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import SimpleHomePage from './pages/SimpleHomePage'

export default function App() {
  return (
    <AuthProvider>
      <DemoTourProvider>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/app" element={<AppLayout />}>
              <Route index element={<RoleHomeRedirect />} />
              <Route path="home" element={<SimpleHomePage />} />
              <Route path="dashboard" element={<DashboardPage />} />

              <Route
                path="patients"
                element={
                  <ProtectedRoute roles={['doctor', 'admin', 'navigator', 'medical', 'patient']}>
                    <PatientsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="patients/new"
                element={
                  <ProtectedRoute roles={['admin', 'navigator', 'doctor']}>
                    <PatientFormPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="patients/:id"
                element={
                  <ProtectedRoute roles={['doctor', 'admin', 'navigator', 'medical', 'patient']}>
                    <PatientFormPage />
                  </ProtectedRoute>
                }
              />

              <Route path="doctors" element={<DoctorsPage />} />
              <Route
                path="doctors/new"
                element={
                  <ProtectedRoute roles={['admin', 'navigator']}>
                    <DoctorFormPage />
                  </ProtectedRoute>
                }
              />
              <Route path="doctors/:id" element={<DoctorFormPage />} />

              <Route path="health-interviews" element={<HealthInterviewsPage />} />
              <Route
                path="health-interviews/new"
                element={
                  <ProtectedRoute roles={['patient', 'admin', 'navigator', 'doctor']}>
                    <HealthInterviewFormPage />
                  </ProtectedRoute>
                }
              />
              <Route path="health-interviews/:id" element={<HealthInterviewDetailPage />} />
              <Route
                path="ai-lab"
                element={
                  <ProtectedRoute roles={['admin', 'navigator', 'doctor']}>
                    <AiLabPage />
                  </ProtectedRoute>
                }
              />

              <Route path="appointments" element={<AppointmentsPage />} />
              <Route path="appointments/book" element={<AppointmentBookPage />} />

              <Route
                path="doctor-dashboard"
                element={
                  <ProtectedRoute roles={['doctor', 'admin', 'navigator']}>
                    <DoctorDashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route path="prescriptions" element={<PrescriptionsPage />} />
              <Route
                path="prescriptions/new"
                element={
                  <ProtectedRoute roles={['admin', 'navigator', 'doctor']}>
                    <PrescriptionFormPage />
                  </ProtectedRoute>
                }
              />
              <Route path="prescriptions/:id" element={<PrescriptionFormPage />} />
              <Route
                path="pharmacy"
                element={
                  <ProtectedRoute roles={['medical', 'admin', 'navigator', 'patient', 'doctor']}>
                    <PharmacyPage />
                  </ProtectedRoute>
                }
              />
              <Route path="payments" element={<PaymentsPage />} />
              <Route path="payments/:id/success" element={<PaymentSuccessPage />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="follow-ups" element={<FollowUpsPage />} />
              <Route path="journey" element={<JourneyTimelinePage />} />
              <Route path="reports" element={<ReportsPage />} />
              <Route
                path="analytics"
                element={
                  <ProtectedRoute roles={['admin', 'navigator', 'doctor', 'patient']}>
                    <AnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="integration"
                element={
                  <ProtectedRoute roles={['admin', 'navigator']}>
                    <IntegrationPage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<ComingSoonPage />} />
            </Route>
          </Route>

          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <DemoTourOverlay />
      </DemoTourProvider>
    </AuthProvider>
  )
}

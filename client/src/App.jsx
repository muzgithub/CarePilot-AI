import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import AppLayout from './components/AppLayout'
import DemoTourOverlay from './components/DemoTourOverlay'
import GlassLoader from './components/GlassLoader'
import ProtectedRoute from './components/ProtectedRoute'
import RoleHomeRedirect from './components/RoleHomeRedirect'
import PublicSiteLayout from './components/PublicSiteLayout'
import { AuthProvider } from './context/AuthContext'
import { DemoTourProvider } from './context/DemoTourContext'

import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'
import ForgotPasswordPage from './pages/ForgotPasswordPage'
import ResetPasswordPage from './pages/ResetPasswordPage'
import VerifyEmailPage from './pages/VerifyEmailPage'
import SimpleHomePage from './pages/SimpleHomePage'
import ComingSoonPage from './pages/ComingSoonPage'
import HomePage from './pages/public/HomePage'
import AboutPage from './pages/public/AboutPage'
import ServicesPage from './pages/public/ServicesPage'
import DoctorsPublicPage from './pages/public/DoctorsPublicPage'
import GuestBookPage from './pages/public/GuestBookPage'
import ContactPage from './pages/public/ContactPage'
import PublicPayPage from './pages/PublicPayPage'
import DemoGuidesPage from './pages/DemoGuidesPage'

const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage'))
const ChangePasswordPage = lazy(() => import('./pages/ChangePasswordPage'))
const AiLabPage = lazy(() => import('./pages/AiLabPage'))
const ReportsPage = lazy(() => import('./pages/ReportsPage'))
const IntegrationPage = lazy(() => import('./pages/IntegrationPage'))
const PharmacyPage = lazy(() => import('./pages/PharmacyPage'))
const DoctorDashboardPage = lazy(() => import('./pages/DoctorDashboardPage'))
const JourneyTimelinePage = lazy(() => import('./pages/JourneyTimelinePage'))
const PaymentsPage = lazy(() => import('./pages/PaymentsPage'))
const PaymentSuccessPage = lazy(() => import('./pages/PaymentSuccessPage'))
const AppointmentsPage = lazy(() => import('./pages/AppointmentsPage'))
const AppointmentBookPage = lazy(() => import('./pages/AppointmentBookPage'))
const PrescriptionsPage = lazy(() => import('./pages/PrescriptionsPage'))
const PrescriptionFormPage = lazy(() => import('./pages/PrescriptionFormPage'))
const PatientsPage = lazy(() => import('./pages/PatientsPage'))
const PatientFormPage = lazy(() => import('./pages/PatientFormPage'))
const DoctorsPage = lazy(() => import('./pages/DoctorsPage'))
const DoctorFormPage = lazy(() => import('./pages/DoctorFormPage'))
const HealthInterviewsPage = lazy(() => import('./pages/HealthInterviewsPage'))
const HealthInterviewFormPage = lazy(() => import('./pages/HealthInterviewFormPage'))
const HealthInterviewDetailPage = lazy(() => import('./pages/HealthInterviewDetailPage'))
const InterviewSuggestBookPage = lazy(() => import('./pages/InterviewSuggestBookPage'))
const NotificationsPage = lazy(() => import('./pages/NotificationsPage'))
const FollowUpsPage = lazy(() => import('./pages/FollowUpsPage'))
const ContactEnquiriesPage = lazy(() => import('./pages/ContactEnquiriesPage'))
const GuestBookingsPage = lazy(() => import('./pages/GuestBookingsPage'))

function PageLoader() {
  return <GlassLoader variant="page" label="Loading page…" />
}

function Lazy({ children }) {
  return <Suspense fallback={<PageLoader />}>{children}</Suspense>
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
    const main = document.getElementById('main-content')
    if (main) main.scrollTop = 0
  }, [pathname])
  return null
}

export default function App() {
  return (
    <AuthProvider>
      <DemoTourProvider>
        <ScrollToTop />
        <Routes>
          <Route element={<PublicSiteLayout />}>
            <Route index element={<HomePage />} />
            <Route path="about" element={<AboutPage />} />
            <Route path="services" element={<ServicesPage />} />
            <Route path="doctors" element={<DoctorsPublicPage />} />
            <Route path="book" element={<GuestBookPage />} />
            <Route path="contact" element={<ContactPage />} />
          </Route>
          <Route path="/pay/:token" element={<PublicPayPage />} />
          <Route path="/demo-guides" element={<DemoGuidesPage />} />
          <Route path="/demo-guides/:docId" element={<DemoGuidesPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify-email" element={<VerifyEmailPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/app" element={<AppLayout />}>
              <Route index element={<RoleHomeRedirect />} />
              <Route path="home" element={<SimpleHomePage />} />
              <Route path="dashboard" element={<Navigate to="/app/home" replace />} />
              <Route
                path="change-password"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['doctor', 'patient']}>
                      <ChangePasswordPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />

              <Route
                path="patients"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['doctor', 'admin', 'navigator', 'medical', 'patient']}>
                      <PatientsPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="patients/new"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator', 'doctor']}>
                      <PatientFormPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="patients/:id"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['doctor', 'admin', 'navigator', 'medical', 'patient']}>
                      <PatientFormPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />

              <Route
                path="doctors"
                element={
                  <Lazy>
                    <DoctorsPage />
                  </Lazy>
                }
              />
              <Route
                path="doctors/new"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator']}>
                      <DoctorFormPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="doctors/:id"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator', 'doctor']}>
                      <DoctorFormPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />

              <Route
                path="health-interviews"
                element={
                  <Lazy>
                    <HealthInterviewsPage />
                  </Lazy>
                }
              />
              <Route
                path="health-interviews/new"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['patient', 'admin', 'navigator', 'doctor']}>
                      <HealthInterviewFormPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="health-interviews/:id/suggest-book"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['patient', 'admin', 'navigator', 'doctor']}>
                      <InterviewSuggestBookPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="health-interviews/:id"
                element={
                  <Lazy>
                    <HealthInterviewDetailPage />
                  </Lazy>
                }
              />
              <Route
                path="ai-lab"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator', 'doctor']}>
                      <AiLabPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />

              <Route
                path="appointments"
                element={
                  <Lazy>
                    <AppointmentsPage />
                  </Lazy>
                }
              />
              <Route
                path="appointments/book"
                element={
                  <Lazy>
                    <AppointmentBookPage />
                  </Lazy>
                }
              />

              <Route
                path="doctor-dashboard"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['doctor', 'admin', 'navigator']}>
                      <DoctorDashboardPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="prescriptions"
                element={
                  <Lazy>
                    <PrescriptionsPage />
                  </Lazy>
                }
              />
              <Route
                path="prescriptions/new"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator', 'doctor']}>
                      <PrescriptionFormPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="prescriptions/:id"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator', 'doctor', 'medical', 'patient']}>
                      <PrescriptionFormPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="pharmacy"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['medical', 'admin', 'navigator', 'patient', 'doctor']}>
                      <PharmacyPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="payments"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['patient', 'admin', 'navigator', 'doctor', 'medical']}>
                      <PaymentsPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="payments/:id/success"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['patient', 'admin', 'navigator', 'doctor', 'medical']}>
                      <PaymentSuccessPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="notifications"
                element={
                  <Lazy>
                    <NotificationsPage />
                  </Lazy>
                }
              />
              <Route
                path="follow-ups"
                element={
                  <Lazy>
                    <FollowUpsPage />
                  </Lazy>
                }
              />
              <Route
                path="journey"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['patient', 'admin', 'navigator', 'doctor', 'medical']}>
                      <JourneyTimelinePage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="reports"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['patient', 'admin', 'navigator', 'doctor', 'medical']}>
                      <ReportsPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="analytics"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator', 'doctor', 'patient']}>
                      <AnalyticsPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="integration"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator']}>
                      <IntegrationPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="contact-enquiries"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator']}>
                      <ContactEnquiriesPage />
                    </ProtectedRoute>
                  </Lazy>
                }
              />
              <Route
                path="guest-bookings"
                element={
                  <Lazy>
                    <ProtectedRoute roles={['admin', 'navigator']}>
                      <GuestBookingsPage />
                    </ProtectedRoute>
                  </Lazy>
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

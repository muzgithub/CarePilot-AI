import express from 'express'
import cors from 'cors'
import morgan from 'morgan'
import cookieParser from 'cookie-parser'
import { connectDb } from './config/db.js'
import { env } from './config/env.js'
import { errorHandler, notFound } from './middleware/errorHandler.js'
import healthRoutes from './routes/health.js'
import authRoutes from './routes/auth.js'
import patientRoutes from './routes/patients.js'
import doctorRoutes from './routes/doctors.js'
import healthInterviewRoutes from './routes/healthInterviews.js'
import aiRoutes, { assignmentRouter } from './routes/ai.js'
import appointmentRoutes from './routes/appointments.js'
import doctorDashboardRoutes from './routes/doctorDashboard.js'
import prescriptionRoutes from './routes/prescriptions.js'
import pharmacyRoutes from './routes/pharmacy.js'
import paymentRoutes from './routes/payments.js'
import notificationRoutes from './routes/notifications.js'
import followUpRoutes from './routes/followUps.js'
import journeyRoutes from './routes/journey.js'
import reportRoutes from './routes/reports.js'
import referralRoutes from './routes/referrals.js'
import analyticsRoutes from './routes/analytics.js'
import dashboardRoutes from './routes/dashboard.js'
import integrationRoutes from './routes/integration.js'
import assistantRoutes from './routes/assistant.js'
import publicSiteRoutes from './routes/publicSite.js'
import publicPaymentsRoutes from './routes/publicPayments.js'
import { handleRazorpayWebhook } from './services/paymentWebhookService.js'
import { runPaymentReminderCron } from './services/paymentCronService.js'

async function main() {
  await connectDb()

  const app = express()

  app.use(
    cors({
      origin: env.clientOrigin,
      credentials: true,
    }),
  )
  app.use(morgan(env.nodeEnv === 'production' ? 'combined' : 'dev'))
  app.post(
    '/api/payments/gateway/webhook',
    express.raw({ type: 'application/json' }),
    async (req, res) => {
      try {
        const sig = req.headers['x-razorpay-signature']
        const result = await handleRazorpayWebhook(req.body, sig)
        return res.status(200).json({ success: true, data: result })
      } catch (err) {
        return res.status(err.status || 500).json({ success: false, message: err.message })
      }
    },
  )
  app.use(express.json({ limit: '2mb' }))
  app.use(express.urlencoded({ extended: true }))
  app.use(cookieParser())

  app.get('/', (_req, res) => {
    res.json({
      success: true,
      message: 'CarePilot API',
      data: { docs: '/api/health' },
    })
  })

  app.use('/api/health', healthRoutes)
  app.use('/api/auth', authRoutes)
  app.use('/api/patients', patientRoutes)
  app.use('/api/doctors', doctorRoutes)
  app.use('/api/health-interviews', healthInterviewRoutes)
  app.use('/api/ai', aiRoutes)
  app.use('/api/assignments', assignmentRouter)
  app.use('/api/appointments', appointmentRoutes)
  app.use('/api/doctor-dashboard', doctorDashboardRoutes)
  app.use('/api/prescriptions', prescriptionRoutes)
  app.use('/api/pharmacy', pharmacyRoutes)
  app.use('/api/payments', paymentRoutes)
  app.use('/api/notifications', notificationRoutes)
  app.use('/api/follow-ups', followUpRoutes)
  app.use('/api/journey', journeyRoutes)
  app.use('/api/reports', reportRoutes)
  app.use('/api/referrals', referralRoutes)
  app.use('/api/analytics', analyticsRoutes)
  app.use('/api/dashboard', dashboardRoutes)
  app.use('/api/integration', integrationRoutes)
  app.use('/api/assistant', assistantRoutes)
  app.use('/api/public', publicSiteRoutes)
  app.use('/api/public/payments', publicPaymentsRoutes)

  app.use(notFound)
  app.use(errorHandler)

  app.listen(env.port, () => {
    const rz =
      env.razorpayKeyId && env.razorpayKeySecret
        ? `Razorpay ${env.razorpayKeyId.startsWith('rzp_live_') ? 'LIVE' : 'TEST'} (${env.razorpayKeyId.slice(0, 12)}…)`
        : 'Razorpay not configured (demo payments only)'
    console.log(`[server] CarePilot API on http://localhost:${env.port}`)
    console.log(`[payments] ${rz}`)

    setInterval(() => {
      runPaymentReminderCron().catch((err) => console.warn('[cron:payments]', err.message))
    }, 60 * 60 * 1000)
    runPaymentReminderCron().catch(() => {})
  })
}

main().catch((err) => {
  console.error('[fatal]', err)
  process.exit(1)
})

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
import analyticsRoutes from './routes/analytics.js'
import dashboardRoutes from './routes/dashboard.js'
import integrationRoutes from './routes/integration.js'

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
  app.use('/api/analytics', analyticsRoutes)
  app.use('/api/dashboard', dashboardRoutes)
  app.use('/api/integration', integrationRoutes)

  app.use(notFound)
  app.use(errorHandler)

  app.listen(env.port, () => {
    console.log(`[server] CarePilot API on http://localhost:${env.port}`)
  })
}

main().catch((err) => {
  console.error('[fatal]', err)
  process.exit(1)
})

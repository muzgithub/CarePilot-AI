import express from 'express'
import compression from 'compression'
import cors from 'cors'
import morgan from 'morgan'
import cookieParser from 'cookie-parser'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import mongoose from 'mongoose'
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
import { seedDoctorPhotos } from './seeds/doctorPhotos.js'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

function isOriginAllowed(origin) {
  if (!origin) return true
  const normalized = origin.replace(/\/+$/, '')
  return env.clientOrigins.some((allowed) => {
    if (allowed === '*') return true
    if (allowed.includes('*')) {
      const pattern = new RegExp(
        '^' + allowed.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*/g, '.*') + '$',
      )
      return pattern.test(normalized)
    }
    return allowed === normalized
  })
}

async function main() {
  if (
    env.isProd &&
    ['carepilot-dev-jwt-secret', 'change-me-carepilot-jwt-secret'].includes(env.jwtSecret)
  ) {
    console.warn('[security] WARNING: JWT_SECRET is using a default placeholder in production!')
  }

  await connectDb()

  const app = express()
  app.set('trust proxy', 1)
  app.use(compression())

  app.use(
    cors({
      origin(origin, callback) {
        if (isOriginAllowed(origin)) return callback(null, true)
        return callback(new Error(`CORS blocked for origin: ${origin}`))
      },
      credentials: true,
    }),
  )
  app.use(morgan(env.isProd ? 'combined' : 'dev'))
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

  const clientDistDir = path.resolve(__dirname, '../../client/dist')
  if (env.serveClient && fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir))
    app.get(/^(?!\/api(?:\/|$)).*/, (_req, res) => {
      res.sendFile(path.join(clientDistDir, 'index.html'))
    })
  }

  app.use(notFound)
  app.use(errorHandler)

  const server = app.listen(env.port, () => {
    const rz =
      env.razorpayKeyId && env.razorpayKeySecret
        ? `Razorpay ${env.razorpayKeyId.startsWith('rzp_live_') ? 'LIVE' : 'TEST'} (${env.razorpayKeyId.slice(0, 12)}…)`
        : 'Razorpay not configured (demo payments only)'
    console.log(`[server] CarePilot API (${env.nodeEnv}) on port ${env.port}`)
    console.log(`[cors] Allowed origins: ${env.clientOrigins.join(', ')}`)
    console.log(`[payments] ${rz}`)

    const cronHandle = setInterval(() => {
      runPaymentReminderCron().catch((err) => console.warn('[cron:payments]', err.message))
    }, 60 * 60 * 1000)
    cronHandle.unref?.()
    runPaymentReminderCron().catch(() => {})
    seedDoctorPhotos().catch((err) => console.warn('[seed:doctor-photos]', err.message))
  })

  const shutdown = (signal) => {
    console.log(`[server] ${signal} received, shutting down gracefully…`)
    server.close(async () => {
      try {
        await mongoose.connection.close()
      } finally {
        process.exit(0)
      }
    })
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'))
  process.on('SIGINT', () => shutdown('SIGINT'))
}

main().catch((err) => {
  console.error('[fatal]', err)
  process.exit(1)
})

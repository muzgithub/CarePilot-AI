import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Always load server/.env regardless of process cwd (nodemon, monorepo root, etc.)
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

function trimEnv(key) {
  return (process.env[key] || '').trim()
}

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appDebug: process.env.APP_DEBUG === 'true' || process.env.NODE_ENV !== 'production',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/carepilot',
  jwtSecret: process.env.JWT_SECRET || 'carepilot-dev-jwt-secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5180',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-3.6-flash',
  groqApiKey: process.env.GROQ_API_KEY || '',
  groqModel: process.env.GROQ_MODEL || 'openai/gpt-oss-20b',
  groqVisionModel: process.env.GROQ_VISION_MODEL || 'qwen/qwen3.8-27b',
  /** Clinic admin inbox + default notify target */
  adminEmail: process.env.ADMIN_EMAIL || 'muzafarahmed840@gmail.com',
  smtpHost: process.env.SMTP_HOST || '',
  smtpPort: Number(process.env.SMTP_PORT || 587),
  smtpSecure: process.env.SMTP_SECURE === 'true',
  smtpUser: process.env.SMTP_USER || '',
  smtpPass: process.env.SMTP_PASS || '',
  smtpFrom:
    process.env.SMTP_FROM ||
    `CarePilot <${process.env.ADMIN_EMAIL || 'muzafarahmed840@gmail.com'}>`,
  /** Razorpay test/live keys — free test mode at dashboard.razorpay.com */
  razorpayKeyId: trimEnv('RAZORPAY_KEY_ID'),
  razorpayKeySecret: trimEnv('RAZORPAY_KEY_SECRET'),
  razorpayWebhookSecret: trimEnv('RAZORPAY_WEBHOOK_SECRET'),
}

export const ROLES = Object.freeze(['patient', 'doctor', 'navigator', 'admin', 'medical'])

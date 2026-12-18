import dotenv from 'dotenv'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// Always load server/.env regardless of process cwd (nodemon, monorepo root, etc.)
dotenv.config({ path: path.resolve(__dirname, '../../.env') })

function trimEnv(key) {
  return (process.env[key] || '').trim()
}

const PROD_DEFAULT_ORIGINS = 'https://care-pilot-ai.vercel.app,https://*.vercel.app'
const LOCAL_DEFAULT_ORIGINS = 'http://localhost:5180,http://127.0.0.1:5180'

function parseOrigins(raw, fallback) {
  return (raw || fallback)
    .split(',')
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean)
}

const isProd =
  trimEnv('NODE_ENV') === 'production' ||
  process.env.RENDER === 'true' ||
  Boolean(process.env.RENDER_SERVICE_ID)
const nodeEnv = trimEnv('NODE_ENV') || (isProd ? 'production' : 'development')
const clientOrigins = parseOrigins(
  process.env.CLIENT_ORIGIN,
  isProd ? PROD_DEFAULT_ORIGINS : LOCAL_DEFAULT_ORIGINS,
)
const mongoUri = isProd
  ? trimEnv('MONGODB_URI_PROD') || trimEnv('MONGODB_URI')
  : trimEnv('MONGODB_URI_LOCAL') || trimEnv('MONGODB_URI') || 'mongodb://127.0.0.1:27017/carepilot'

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv,
  isProd,
  /** Demo (@carepilot.local) accounts are read-only unless DEMO_READ_ONLY=false (used in CI parity QA). */
  demoReadOnly: process.env.DEMO_READ_ONLY !== 'false',
  appDebug: isProd ? process.env.APP_DEBUG === 'true' : process.env.APP_DEBUG !== 'false',
  serveClient: process.env.SERVE_CLIENT === 'true',
  mongoUri,
  jwtSecret: trimEnv('JWT_SECRET') || 'carepilot-dev-jwt-secret',
  jwtExpiresIn: trimEnv('JWT_EXPIRES_IN') || '7d',
  clientOrigin: clientOrigins[0] || (isProd ? 'https://care-pilot-ai.vercel.app' : 'http://localhost:5180'),
  clientOrigins,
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

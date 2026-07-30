import dotenv from 'dotenv'

dotenv.config()

export const env = {
  port: Number(process.env.PORT || 5000),
  nodeEnv: process.env.NODE_ENV || 'development',
  appDebug: process.env.APP_DEBUG === 'true' || process.env.NODE_ENV !== 'production',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/carepilot',
  jwtSecret: process.env.JWT_SECRET || 'carepilot-dev-jwt-secret',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5180',
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  geminiModel: process.env.GEMINI_MODEL || 'gemini-2.0-flash',
}

export const ROLES = Object.freeze(['patient', 'doctor', 'navigator', 'admin', 'medical'])

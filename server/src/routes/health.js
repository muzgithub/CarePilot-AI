import { Router } from 'express'
import mongoose from 'mongoose'
import { success } from '../utils/response.js'
import { env } from '../config/env.js'

const router = Router()

router.get('/', (_req, res) => {
  const dbState = mongoose.connection.readyState
  const dbLabel = { 0: 'disconnected', 1: 'connected', 2: 'connecting', 3: 'disconnecting' }[dbState]

  return success(res, {
    status: 'ok',
    app: 'CarePilot',
    stack: 'mern',
    module: 'parity-complete',
    env: env.nodeEnv,
    database: dbLabel,
    gemini_configured: Boolean(env.geminiApiKey),
  })
})

export default router

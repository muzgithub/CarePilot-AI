import { User } from '../models/User.js'
import { Doctor } from '../models/Doctor.js'
import { env } from '../config/env.js'
import { error } from '../utils/response.js'
import { verifyToken } from '../utils/jwt.js'
import { cacheDelete, cacheGet, cacheSet } from '../utils/memoryCache.js'

const AUTH_TTL_MS = 20000

/** Doctor logins are only valid while linked to an active doctor profile. */
export async function hasActiveDoctorProfile(user) {
  if (user.role !== 'doctor') return true
  return Boolean(await Doctor.exists({ user_id: user._id, is_active: true }))
}

export function clearAuthCache(userId) {
  cacheDelete(`auth:${userId}`)
}

async function loadActiveUser(userId) {
  const key = `auth:${userId}`
  const cached = cacheGet(key)
  if (cached) return cached
  const user = await User.findById(userId)
  if (!user?.is_active || !(await hasActiveDoctorProfile(user))) return null
  cacheSet(key, user, AUTH_TTL_MS)
  return user
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE'])

export function isDemoUser(user) {
  return Boolean(user?.email && String(user.email).toLowerCase().endsWith('@carepilot.local'))
}

function isAllowedDemoWrite(req) {
  const fullPath = `${req.baseUrl || ''}${req.path || ''}`
  return fullPath === '/api/auth/logout' || fullPath === '/api/assistant/chat'
}

function extractBearer(req) {
  const header = req.headers.authorization || ''
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim()
  }
  return null
}

export async function authenticate(req, res, next) {
  try {
    const token = extractBearer(req)
    if (!token) {
      return error(res, 'Unauthorized', 401)
    }

    let claims
    try {
      claims = verifyToken(token)
    } catch {
      return error(res, 'Unauthorized', 401)
    }

    const userId = claims.sub
    if (!userId) {
      return error(res, 'Unauthorized', 401)
    }

    const user = await loadActiveUser(userId)
    if (!user || !user.is_active) {
      return error(res, 'Unauthorized', 401)
    }

    req.user = user
    req.token = token

    if (
      env.demoReadOnly &&
      isDemoUser(user) &&
      WRITE_METHODS.has(req.method) &&
      !isAllowedDemoWrite(req)
    ) {
      return error(
        res,
        'Demo mode is read-only. Sign in with a real account to create, edit, or delete data.',
        403,
      )
    }

    return next()
  } catch (err) {
    return next(err)
  }
}

/** Require one of the given roles after authenticate. */
export function requireRoles(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return error(res, 'Unauthorized', 401)
    }
    if (roles.length && !roles.includes(req.user.role)) {
      return error(res, 'Forbidden', 403)
    }
    return next()
  }
}

/** Optional auth — attaches user if token valid, never 401. */
export async function optionalAuth(req, _res, next) {
  try {
    const token = extractBearer(req)
    if (!token) {
      return next()
    }
    const claims = verifyToken(token)
    const user = await loadActiveUser(claims.sub)
    if (user?.is_active) {
      req.user = user
      req.token = token
    }
  } catch {
    // ignore invalid token for optional routes
  }
  return next()
}

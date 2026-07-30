import { User } from '../models/User.js'
import { error } from '../utils/response.js'
import { verifyToken } from '../utils/jwt.js'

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

    const user = await User.findById(userId)
    if (!user || !user.is_active) {
      return error(res, 'Unauthorized', 401)
    }

    req.user = user
    req.token = token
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
    const user = await User.findById(claims.sub)
    if (user?.is_active) {
      req.user = user
      req.token = token
    }
  } catch {
    // ignore invalid token for optional routes
  }
  return next()
}

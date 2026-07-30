import { error } from '../utils/response.js'
import { env } from '../config/env.js'

export function notFound(_req, res) {
  return error(res, 'Not found', 404)
}

export function errorHandler(err, _req, res, _next) {
  console.error('[error]', err)

  if (err?.name === 'ValidationError') {
    const errors = {}
    for (const [key, val] of Object.entries(err.errors || {})) {
      errors[key] = val.message
    }
    return error(res, 'Validation failed', 422, errors)
  }

  if (err?.code === 11000) {
    return error(res, 'Duplicate key', 422, { email: 'An account with this email already exists.' })
  }

  const status = err.status || err.statusCode || 500
  const message =
    status === 500 && !env.appDebug ? 'Internal server error' : err.message || 'Internal server error'

  return error(res, message, status)
}

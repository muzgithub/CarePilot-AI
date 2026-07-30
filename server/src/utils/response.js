/** Match original PHP CarePilot API envelope. */

export function success(res, data = null, message = 'Success', status = 200) {
  return res.status(status).json({
    success: true,
    message,
    data,
  })
}

export function error(res, message, status = 400, errors = null) {
  const payload = {
    success: false,
    message,
  }
  if (errors != null) {
    payload.errors = errors
  }
  return res.status(status).json(payload)
}

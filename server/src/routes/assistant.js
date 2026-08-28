import { Router } from 'express'
import { authenticate, requireRoles } from '../middleware/auth.js'
import {
  assistantHintsForRole,
  chatWithAssistant,
} from '../services/assistantChatService.js'
import { error, success } from '../utils/response.js'

const router = Router()

router.use(authenticate)
router.use(requireRoles('admin', 'navigator', 'doctor', 'patient', 'medical'))

router.get('/hints', (req, res) => {
  const pathname = String(req.query.pathname || '').trim()
  return success(res, {
    hints: assistantHintsForRole(req.user.role, pathname),
    role: req.user.role,
    pathname: pathname || null,
  })
})

router.post('/chat', async (req, res, next) => {
  try {
    const data = await chatWithAssistant(req.user, req.body || {})
    return success(res, data, 'Assistant reply ready')
  } catch (err) {
    if (err.status === 422) return error(res, err.message, 422, err.errors)
    if (err.status) return error(res, err.message, err.status, err.errors)
    return next(err)
  }
})

export default router

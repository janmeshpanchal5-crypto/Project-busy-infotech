import { Router } from 'express'
import { createAuthController } from '../controllers/auth.controller.js'
import { createAuthMiddleware, requireRole } from '../middleware/auth.middleware.js'

export function createAuthRouter(db) {
  const router = Router()
  const controller = createAuthController(db)
  const authenticate = createAuthMiddleware(db)

  router.post('/register', controller.register)
  router.post('/login', controller.login)
  router.get('/me', authenticate, controller.me)
  router.get('/users', authenticate, requireRole('COORDINATOR'), controller.listUsers)
  router.patch('/users/:id/role', authenticate, requireRole('COORDINATOR'), controller.updateRole)

  return router
}

export default createAuthRouter

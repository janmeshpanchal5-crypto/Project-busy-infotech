import { Router } from 'express'
import { createProgramController } from '../controllers/program.controller.js'
import { createAuthMiddleware, requireRole } from '../middleware/auth.middleware.js'

export function createProgramRouter(db) {
  const router = Router()
  const controller = createProgramController(db)
  const authenticate = createAuthMiddleware(db)

  router.use(authenticate)

  router.get('/', controller.list)
  router.get('/:id', controller.getById)
  router.post('/', requireRole('COORDINATOR'), controller.create)
  router.patch('/:id', requireRole('COORDINATOR'), controller.update)
  router.post('/:id/archive', requireRole('COORDINATOR'), controller.archive)
  router.post('/:id/restore', requireRole('COORDINATOR'), controller.restore)

  router.get('/:id/members', controller.listMembers)
  router.post('/:id/members', requireRole('COORDINATOR'), controller.addMember)
  router.delete('/:id/members/:userId', requireRole('COORDINATOR'), controller.removeMember)

  return router
}

export default createProgramRouter

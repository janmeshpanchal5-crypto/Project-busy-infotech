import { Router } from 'express'
import { createShiftController } from '../controllers/shift.controller.js'
import { createInsightsController } from '../controllers/insights.controller.js'
import { createAuthMiddleware, requireRole } from '../middleware/auth.middleware.js'

export function createShiftRouter(db) {
  const router = Router()
  const controller = createShiftController(db)
  const insightsController = createInsightsController(db)
  const authenticate = createAuthMiddleware(db)

  router.use(authenticate)

  router.get('/', controller.list)
  router.get('/export/roster.csv', requireRole('COORDINATOR'), controller.exportRoster)
  router.post('/recurring', requireRole('COORDINATOR'), controller.createRecurring)

  router.get('/:id', controller.getById)
  router.post('/', requireRole('COORDINATOR'), controller.create)
  router.patch('/:id', requireRole('COORDINATOR'), controller.update)
  router.delete('/:id', requireRole('COORDINATOR'), controller.remove)

  router.post('/:id/close', requireRole('COORDINATOR'), controller.close)
  router.post('/:id/reopen', requireRole('COORDINATOR'), controller.reopen)
  router.patch('/:id/status', requireRole('COORDINATOR'), controller.updateStatus)
  router.post('/:id/notes', requireRole('COORDINATOR'), insightsController.addNote)

  router.post('/:id/signup', controller.signup)
  router.delete('/:id/signup', controller.cancelSignup)
  router.delete('/:id/signup/:userId', requireRole('COORDINATOR'), controller.cancelSignup)

  return router
}

export default createShiftRouter

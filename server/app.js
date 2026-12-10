import express from 'express'
import cors from 'cors'
import defaultPrisma from './prisma.js'
import { createAuthRouter } from './routes/auth.routes.js'
import { createProgramRouter } from './routes/program.routes.js'
import { createShiftRouter } from './routes/shift.routes.js'
import { createInsightsController } from './controllers/insights.controller.js'
import { createAuthMiddleware, requireRole } from './middleware/auth.middleware.js'
import { AppError } from './utils/errors.js'

export function createApp({ db = defaultPrisma } = {}) {
  const app = express()
  app.disable('x-powered-by')

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    next()
  })

  const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
          return callback(null, true)
        }
        return callback(new AppError(403, 'CORS origin not allowed', 'CORS_FORBIDDEN'))
      },
    })
  )
  app.use(express.json({ limit: '1mb' }))

  app.get('/', (_req, res) => res.json({ message: 'Volunteer Scheduling API is running' }))
  app.get('/api/health', (_req, res) => res.json({ success: true }))

  app.use('/api/auth', createAuthRouter(db))
  app.use('/api/programs', createProgramRouter(db))
  app.use('/api/shifts', createShiftRouter(db))

  const authenticate = createAuthMiddleware(db)
  const insightsController = createInsightsController(db)
  app.get('/api/dashboard', authenticate, insightsController.dashboard)
  app.get('/api/activity', authenticate, insightsController.activity)
  app.get('/api/alerts', authenticate, requireRole('COORDINATOR'), insightsController.listAlerts)
  app.post('/api/alerts/:shiftId/dismiss', authenticate, requireRole('COORDINATOR'), insightsController.dismissAlert)

  app.use((_req, _res, next) => {
    next(new AppError(404, 'Route not found', 'NOT_FOUND'))
  })

  // Central error handler: maps known AppError & Prisma codes without leaking internals.
  app.use((err, _req, res, _next) => {
    if (err instanceof AppError) {
      return res.status(err.statusCode).json({
        message: err.message,
        code: err.code,
        ...(err.details ? { details: err.details } : {}),
      })
    }

    if (err?.code === 'P2002') {
      return res.status(409).json({
        message: 'A record with those unique details already exists',
        code: 'UNIQUE_CONFLICT',
      })
    }

    if (err?.code === 'P2025') {
      return res.status(404).json({
        message: 'Requested record was not found',
        code: 'NOT_FOUND',
      })
    }

    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({
        message: 'Invalid JSON request body',
        code: 'INVALID_JSON',
      })
    }

    console.error('Unhandled API error:', err)
    return res.status(500).json({
      message: 'Internal server error',
      code: 'INTERNAL_ERROR',
    })
  })

  return app
}

export default createApp()

import jwt from 'jsonwebtoken'
import { AppError } from '../utils/errors.js'

export function getJwtSecret() {
  const secret = process.env.JWT_SECRET
  if (!secret || secret.trim().length < 16) {
    throw new Error('JWT_SECRET environment variable must be set and at least 16 characters long.')
  }
  return secret
}

export function createAuthMiddleware(db) {
  return async function authenticate(req, _res, next) {
    try {
      const authHeader = req.headers.authorization || ''
      if (!authHeader.startsWith('Bearer ')) {
        return next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'))
      }

      const token = authHeader.slice(7).trim()
      if (!token) {
        return next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'))
      }

      let decoded
      try {
        decoded = jwt.verify(token, getJwtSecret())
      } catch {
        return next(new AppError(401, 'Invalid or expired authentication token', 'INVALID_TOKEN'))
      }

      const user = await db.user.findUnique({
        where: { id: decoded.sub },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          createdAt: true,
        },
      })

      if (!user) {
        return next(new AppError(401, 'User account no longer exists', 'UNAUTHORIZED'))
      }

      req.user = user
      return next()
    } catch (err) {
      return next(err)
    }
  }
}

export function requireRole(...allowedRoles) {
  return function roleGuard(req, _res, next) {
    if (!req.user) {
      return next(new AppError(401, 'Authentication required', 'UNAUTHORIZED'))
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError(403, 'You do not have permission to perform this action', 'FORBIDDEN'))
    }
    return next()
  }
}

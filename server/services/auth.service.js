import bcrypt from 'bcryptjs'
import jwt from 'jsonwebtoken'
import { AppError } from '../utils/errors.js'
import { getJwtSecret } from '../middleware/auth.middleware.js'

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function sanitizeUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    createdAt: user.createdAt,
  }
}

function signAccessToken(user) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
      email: user.email,
    },
    getJwtSecret(),
    { expiresIn: '7d' }
  )
}

export async function registerUser(db, { name, email, password }) {
  const cleanName = typeof name === 'string' ? name.trim() : ''
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''

  if (cleanName.length < 2) {
    throw new AppError(400, 'Name must be at least 2 characters long', 'VALIDATION_ERROR')
  }
  if (!EMAIL_REGEX.test(cleanEmail)) {
    throw new AppError(400, 'Please provide a valid email address', 'VALIDATION_ERROR')
  }
  if (typeof password !== 'string' || password.length < 8) {
    throw new AppError(400, 'Password must be at least 8 characters long', 'VALIDATION_ERROR')
  }

  const existing = await db.user.findUnique({ where: { email: cleanEmail } })
  if (existing) {
    throw new AppError(409, 'An account with this email already exists', 'EMAIL_EXISTS')
  }

  const passwordHash = await bcrypt.hash(password, 10)

  // Public registration always creates a VOLUNTEER to prevent role self-escalation.
  const user = await db.user.create({
    data: {
      name: cleanName,
      email: cleanEmail,
      passwordHash,
      role: 'VOLUNTEER',
    },
  })

  return {
    token: signAccessToken(user),
    user: sanitizeUser(user),
  }
}

export async function loginUser(db, { email, password }) {
  const cleanEmail = typeof email === 'string' ? email.trim().toLowerCase() : ''
  if (!cleanEmail || typeof password !== 'string' || !password) {
    throw new AppError(400, 'Email and password are required', 'VALIDATION_ERROR')
  }

  const user = await db.user.findUnique({ where: { email: cleanEmail } })
  if (!user) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS')
  }

  const passwordMatches = await bcrypt.compare(password, user.passwordHash)
  if (!passwordMatches) {
    throw new AppError(401, 'Invalid email or password', 'INVALID_CREDENTIALS')
  }

  return {
    token: signAccessToken(user),
    user: sanitizeUser(user),
  }
}

export async function listUsers(db, { role } = {}) {
  const where = role ? { role } : {}
  return db.user.findMany({
    where,
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      createdAt: true,
      memberships: {
        select: {
          programId: true,
          program: { select: { id: true, name: true, isArchived: true } },
        },
      },
      _count: {
        select: { signups: true },
      },
    },
  })
}

export async function updateUserRole(db, { actorId, targetUserId, role }) {
  if (!['COORDINATOR', 'VOLUNTEER'].includes(role)) {
    throw new AppError(400, 'Role must be COORDINATOR or VOLUNTEER', 'VALIDATION_ERROR')
  }
  if (actorId === targetUserId && role !== 'COORDINATOR') {
    throw new AppError(400, 'You cannot remove your own Coordinator role', 'CANNOT_SELF_DEMOTE')
  }

  const existing = await db.user.findUnique({ where: { id: targetUserId } })
  if (!existing) {
    throw new AppError(404, 'User not found', 'NOT_FOUND')
  }

  const updated = await db.user.update({
    where: { id: targetUserId },
    data: { role },
    select: { id: true, name: true, email: true, role: true, createdAt: true },
  })

  return updated
}

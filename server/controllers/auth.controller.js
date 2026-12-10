import { asyncHandler } from '../utils/errors.js'
import * as authService from '../services/auth.service.js'

export function createAuthController(db) {
  return {
    register: asyncHandler(async (req, res) => {
      const result = await authService.registerUser(db, req.body || {})
      res.status(201).json(result)
    }),

    login: asyncHandler(async (req, res) => {
      const result = await authService.loginUser(db, req.body || {})
      res.json(result)
    }),

    me: asyncHandler(async (req, res) => {
      res.json({ user: req.user })
    }),

    listUsers: asyncHandler(async (req, res) => {
      const role = req.query.role
      const users = await authService.listUsers(db, { role })
      res.json({ users })
    }),

    updateRole: asyncHandler(async (req, res) => {
      const user = await authService.updateUserRole(db, {
        actorId: req.user.id,
        targetUserId: req.params.id,
        role: req.body?.role,
      })
      res.json({ user })
    }),
  }
}

import { asyncHandler } from '../utils/errors.js'
import * as shiftService from '../services/shift.service.js'

export function createShiftController(db) {
  return {
    list: asyncHandler(async (req, res) => {
      const result = await shiftService.listShifts(db, req.user.id, req.query)
      res.json(result)
    }),

    exportRoster: asyncHandler(async (req, res) => {
      const csv = await shiftService.exportRosterCsv(db, req.query)
      res.setHeader('Content-Type', 'text/csv; charset=utf-8')
      res.setHeader('Content-Disposition', 'attachment; filename="volunteer-roster.csv"')
      res.send(csv)
    }),

    createRecurring: asyncHandler(async (req, res) => {
      const result = await shiftService.createRecurringShifts(db, req.user.id, req.body || {})
      res.status(201).json(result)
    }),

    getById: asyncHandler(async (req, res) => {
      const shift = await shiftService.getShiftById(db, req.params.id, req.user.id)
      res.json({ shift })
    }),

    create: asyncHandler(async (req, res) => {
      const shift = await shiftService.createShift(db, req.user.id, req.body || {})
      res.status(201).json({ shift })
    }),

    update: asyncHandler(async (req, res) => {
      const shift = await shiftService.updateShift(db, req.user.id, req.params.id, req.body || {})
      res.json({ shift })
    }),

    remove: asyncHandler(async (req, res) => {
      const result = await shiftService.deleteShift(db, req.user.id, req.params.id)
      res.json(result)
    }),

    close: asyncHandler(async (req, res) => {
      const shift = await shiftService.closeShift(db, req.user.id, req.params.id, req.body?.note)
      res.json({ shift })
    }),

    reopen: asyncHandler(async (req, res) => {
      const shift = await shiftService.reopenShift(db, req.user.id, req.params.id, req.body?.note)
      res.json({ shift })
    }),

    updateStatus: asyncHandler(async (req, res) => {
      const shift = await shiftService.transitionShiftStatus(db, req.user.id, req.params.id, req.body || {})
      res.json({ shift })
    }),

    signup: asyncHandler(async (req, res) => {
      const shift = await shiftService.signupForShift(db, req.user, req.params.id)
      res.status(201).json({ shift })
    }),

    cancelSignup: asyncHandler(async (req, res) => {
      const targetUserId = req.params.userId || req.user.id
      const shift = await shiftService.cancelSignup(db, req.user, req.params.id, targetUserId)
      res.json({ shift })
    }),
  }
}

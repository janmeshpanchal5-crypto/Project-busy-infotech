import { asyncHandler } from '../utils/errors.js'
import { getDashboardData } from '../services/dashboard.service.js'
import {
  addCoordinatorNote,
  dismissUnderstaffedAlert,
  getUnderstaffedAlerts,
  listActivityEvents,
} from '../services/activityAndAlerts.service.js'

export function createInsightsController(db) {
  return {
    dashboard: asyncHandler(async (req, res) => {
      const data = await getDashboardData(db, req.user)
      res.json(data)
    }),

    activity: asyncHandler(async (req, res) => {
      const data = await listActivityEvents(db, req.query)
      res.json(data)
    }),

    addNote: asyncHandler(async (req, res) => {
      const event = await addCoordinatorNote(db, req.user.id, req.params.id, req.body?.note)
      res.status(201).json({ event })
    }),

    listAlerts: asyncHandler(async (req, res) => {
      const includeDismissed = req.query.includeDismissed === 'true'
      const data = await getUnderstaffedAlerts(db, req.user.id, { includeDismissed })
      res.json(data)
    }),

    dismissAlert: asyncHandler(async (req, res) => {
      const result = await dismissUnderstaffedAlert(db, req.user.id, req.params.shiftId)
      res.json(result)
    }),
  }
}

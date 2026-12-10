import { asyncHandler } from '../utils/errors.js'
import * as programService from '../services/program.service.js'

export function createProgramController(db) {
  return {
    list: asyncHandler(async (req, res) => {
      const includeArchived = req.query.includeArchived === 'true'
      const programs = await programService.listPrograms(db, {
        userId: req.user.id,
        includeArchived,
      })
      res.json({ programs })
    }),

    getById: asyncHandler(async (req, res) => {
      const program = await programService.getProgramById(db, req.params.id)
      res.json({ program })
    }),

    create: asyncHandler(async (req, res) => {
      const program = await programService.createProgram(db, req.body || {})
      res.status(201).json({ program })
    }),

    update: asyncHandler(async (req, res) => {
      const program = await programService.updateProgram(db, req.params.id, req.body || {})
      res.json({ program })
    }),

    archive: asyncHandler(async (req, res) => {
      const program = await programService.archiveProgram(db, req.params.id)
      res.json({ program })
    }),

    restore: asyncHandler(async (req, res) => {
      const program = await programService.restoreProgram(db, req.params.id)
      res.json({ program })
    }),

    listMembers: asyncHandler(async (req, res) => {
      const members = await programService.listProgramMembers(db, req.params.id)
      res.json({ members })
    }),

    addMember: asyncHandler(async (req, res) => {
      const membership = await programService.addProgramMember(db, req.params.id, req.body?.userId)
      res.status(201).json({ membership })
    }),

    removeMember: asyncHandler(async (req, res) => {
      const result = await programService.removeProgramMember(db, req.params.id, req.params.userId)
      res.json(result)
    }),
  }
}

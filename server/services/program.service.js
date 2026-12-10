import { AppError } from '../utils/errors.js'

export async function listPrograms(db, { userId, includeArchived = false } = {}) {
  const where = includeArchived ? {} : { isArchived: false }
  const programs = await db.program.findMany({
    where,
    include: {
      members: true,
      _count: {
        select: {
          members: true,
          shifts: { where: { deletedAt: null } },
        },
      },
    },
  })

  return programs.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    isArchived: p.isArchived,
    archivedAt: p.archivedAt,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    memberCount: p._count?.members ?? p.members?.length ?? 0,
    shiftCount: p._count?.shifts ?? 0,
    isMember: Boolean(userId && p.members?.some((m) => m.userId === userId)),
  }))
}

export async function getProgramById(db, programId) {
  const program = await db.program.findUnique({
    where: { id: programId },
    include: {
      members: true,
      _count: {
        select: {
          members: true,
          shifts: { where: { deletedAt: null } },
        },
      },
    },
  })

  if (!program) {
    throw new AppError(404, 'Program not found', 'NOT_FOUND')
  }

  return program
}

async function ensureUniqueProgramName(db, name, excludeId = null) {
  const existing = await db.program.findMany({
    where: {
      isArchived: false,
      ...(excludeId ? { id: { not: excludeId } } : {}),
    },
  })

  const normalized = name.trim().toLowerCase()
  if (existing.some((p) => p.name.trim().toLowerCase() === normalized)) {
    throw new AppError(409, 'An active program with this name already exists', 'PROGRAM_NAME_EXISTS')
  }
}

export async function createProgram(db, { name, description }) {
  const cleanName = typeof name === 'string' ? name.trim() : ''
  if (cleanName.length < 2) {
    throw new AppError(400, 'Program name must be at least 2 characters long', 'VALIDATION_ERROR')
  }

  await ensureUniqueProgramName(db, cleanName)

  return db.program.create({
    data: {
      name: cleanName,
      description: typeof description === 'string' && description.trim() ? description.trim() : null,
    },
  })
}

export async function updateProgram(db, programId, { name, description }) {
  const program = await db.program.findUnique({ where: { id: programId } })
  if (!program) {
    throw new AppError(404, 'Program not found', 'NOT_FOUND')
  }
  if (program.isArchived) {
    throw new AppError(400, 'Archived programs must be restored before editing', 'PROGRAM_ARCHIVED')
  }

  const data = {}
  if (name !== undefined) {
    const cleanName = typeof name === 'string' ? name.trim() : ''
    if (cleanName.length < 2) {
      throw new AppError(400, 'Program name must be at least 2 characters long', 'VALIDATION_ERROR')
    }
    await ensureUniqueProgramName(db, cleanName, programId)
    data.name = cleanName
  }

  if (description !== undefined) {
    data.description = typeof description === 'string' && description.trim() ? description.trim() : null
  }

  return db.program.update({
    where: { id: programId },
    data,
  })
}

export async function archiveProgram(db, programId) {
  const program = await db.program.findUnique({ where: { id: programId } })
  if (!program) {
    throw new AppError(404, 'Program not found', 'NOT_FOUND')
  }
  if (program.isArchived) {
    throw new AppError(400, 'Program is already archived', 'ALREADY_ARCHIVED')
  }

  return db.program.update({
    where: { id: programId },
    data: { isArchived: true, archivedAt: new Date() },
  })
}

export async function restoreProgram(db, programId) {
  const program = await db.program.findUnique({ where: { id: programId } })
  if (!program) {
    throw new AppError(404, 'Program not found', 'NOT_FOUND')
  }
  if (!program.isArchived) {
    throw new AppError(400, 'Program is not archived', 'NOT_ARCHIVED')
  }

  await ensureUniqueProgramName(db, program.name, program.id)

  return db.program.update({
    where: { id: programId },
    data: { isArchived: false, archivedAt: null },
  })
}

export async function listProgramMembers(db, programId) {
  const program = await db.program.findUnique({ where: { id: programId } })
  if (!program) {
    throw new AppError(404, 'Program not found', 'NOT_FOUND')
  }

  return db.programMembership.findMany({
    where: { programId },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
    },
  })
}

export async function addProgramMember(db, programId, userId) {
  if (!userId) {
    throw new AppError(400, 'userId is required', 'VALIDATION_ERROR')
  }

  const program = await db.program.findUnique({ where: { id: programId } })
  if (!program) {
    throw new AppError(404, 'Program not found', 'NOT_FOUND')
  }
  if (program.isArchived) {
    throw new AppError(400, 'Cannot add members to an archived program', 'PROGRAM_ARCHIVED')
  }

  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user) {
    throw new AppError(404, 'User not found', 'NOT_FOUND')
  }

  const existing = await db.programMembership.findUnique({
    where: { userId_programId: { userId, programId } },
  })
  if (existing) {
    throw new AppError(409, 'User is already a member of this program', 'ALREADY_MEMBER')
  }

  return db.programMembership.create({
    data: { userId, programId },
    include: {
      user: { select: { id: true, name: true, email: true, role: true } },
    },
  })
}

export async function removeProgramMember(db, programId, userId) {
  const existing = await db.programMembership.findUnique({
    where: { userId_programId: { userId, programId } },
  })
  if (!existing) {
    throw new AppError(404, 'Membership not found', 'NOT_FOUND')
  }

  await db.programMembership.delete({
    where: { userId_programId: { userId, programId } },
  })

  return { removed: true, userId, programId }
}

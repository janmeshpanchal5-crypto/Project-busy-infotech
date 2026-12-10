import { AppError } from '../utils/errors.js'
import {
  deriveFillState,
  formatUtcDate,
  normalizeUtcDate,
  parseShiftTiming,
} from '../utils/shiftDates.js'

const VALID_FILL_STATES = ['OPEN', 'PARTIALLY_FILLED', 'FILLED', 'CLOSED']
const SORT_FIELD_MAP = {
  date: 'startAt',
  startAt: 'startAt',
  fillState: 'fillState',
  requiredHeadcount: 'requiredHeadcount',
  location: 'location',
  createdAt: 'createdAt',
}

export function formatShift(shift, currentUserId = null) {
  const signupCount = shift.signups ? shift.signups.length : shift._count?.signups ?? 0
  return {
    id: shift.id,
    programId: shift.programId,
    program: shift.program
      ? { id: shift.program.id, name: shift.program.name, isArchived: shift.program.isArchived }
      : undefined,
    date: formatUtcDate(shift.date),
    startTime: shift.startTime,
    durationMinutes: shift.durationMinutes,
    startAt: shift.startAt,
    endAt: shift.endAt,
    location: shift.location,
    requiredHeadcount: shift.requiredHeadcount,
    signupCount,
    spotsRemaining: Math.max(0, shift.requiredHeadcount - signupCount),
    fillState: shift.fillState,
    closedAt: shift.closedAt,
    createdAt: shift.createdAt,
    updatedAt: shift.updatedAt,
    isSignedUp: Boolean(currentUserId && shift.signups?.some((s) => s.userId === currentUserId)),
    signups: shift.signups
      ? shift.signups.map((s) => ({
          id: s.id,
          userId: s.userId,
          createdAt: s.createdAt,
          user: s.user,
        }))
      : undefined,
    events: shift.events,
  }
}

async function lockShiftRow(tx, shiftId) {
  if (typeof tx.$queryRaw === 'function') {
    await tx.$queryRaw`SELECT id FROM "volunteer_hub"."Shift" WHERE id = ${shiftId} FOR UPDATE`
  }
}

function buildShiftFilterWhere(query = {}, currentUserId = null) {
  const where = { deletedAt: null }

  if (query.includeArchivedPrograms !== 'true') {
    where.program = { isArchived: false }
  }

  if (query.programId) {
    where.programId = String(query.programId)
  }

  if (query.fillState) {
    const states = String(query.fillState)
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter((s) => VALID_FILL_STATES.includes(s))
    if (states.length === 1) {
      where.fillState = states[0]
    } else if (states.length > 1) {
      where.fillState = { in: states }
    }
  }

  if (query.dateFrom || query.dateTo) {
    where.startAt = {}
    if (query.dateFrom) {
      where.startAt.gte = normalizeUtcDate(String(query.dateFrom))
    }
    if (query.dateTo) {
      const endDay = normalizeUtcDate(String(query.dateTo))
      where.startAt.lte = new Date(endDay.getTime() + 24 * 60 * 60 * 1000 - 1)
    }
  }

  if (query.q && String(query.q).trim()) {
    const needle = String(query.q).trim()
    where.OR = [
      { location: { contains: needle, mode: 'insensitive' } },
      { program: { name: { contains: needle, mode: 'insensitive' } } },
    ]
  }

  if (query.mine === 'true' && currentUserId) {
    where.signups = { some: { userId: currentUserId } }
  }

  return where
}

export async function getShiftById(db, shiftId, currentUserId = null) {
  const shift = await db.shift.findUnique({
    where: { id: shiftId },
    include: {
      program: true,
      signups: {
        include: { user: { select: { id: true, name: true, email: true, role: true } } },
      },
      events: {
        orderBy: { createdAt: 'desc' },
        include: { actor: { select: { id: true, name: true, email: true, role: true } } },
      },
    },
  })

  if (!shift || shift.deletedAt) {
    throw new AppError(404, 'Shift not found', 'NOT_FOUND')
  }

  return formatShift(shift, currentUserId)
}

export async function listShifts(db, currentUserId = null, query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 10))
  const sortField = SORT_FIELD_MAP[query.sortBy] || 'startAt'
  const sortDir = String(query.sortDir).toLowerCase() === 'desc' ? 'desc' : 'asc'

  const where = buildShiftFilterWhere(query, currentUserId)

  // Note: mockDb handles most filters; if `mine === 'true'`, apply in-memory guard cleanly if needed.
  const hasMineFilter = query.mine === 'true' && currentUserId

  if (hasMineFilter && db._store) {
    const mineWhere = { ...where }
    delete mineWhere.signups
    const allMatching = await db.shift.findMany({
      where: mineWhere,
      orderBy: [{ [sortField]: sortDir }],
      include: {
        program: true,
        signups: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
        },
      },
    })
    const filtered = allMatching.filter((s) => s.signups.some((sig) => sig.userId === currentUserId))
    const total = filtered.length
    const totalPages = Math.max(1, Math.ceil(total / limit))
    const paged = filtered.slice((page - 1) * limit, page * limit)
    return {
      items: paged.map((s) => formatShift(s, currentUserId)),
      total,
      page,
      limit,
      totalPages,
    }
  }

  const [total, shifts] = await Promise.all([
    db.shift.count({ where }),
    db.shift.findMany({
      where,
      orderBy: [{ [sortField]: sortDir }],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        program: true,
        signups: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
        },
      },
    }),
  ])

  return {
    items: shifts.map((s) => formatShift(s, currentUserId)),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  }
}

export async function createShift(db, actorId, payload) {
  const { programId, date, startTime, durationMinutes, location, requiredHeadcount } = payload

  if (!programId) {
    throw new AppError(400, 'programId is required', 'VALIDATION_ERROR')
  }
  const cleanLocation = typeof location === 'string' ? location.trim() : ''
  if (cleanLocation.length < 2) {
    throw new AppError(400, 'Location must be at least 2 characters long', 'VALIDATION_ERROR')
  }
  const headcount = Number(requiredHeadcount)
  if (!Number.isInteger(headcount) || headcount < 1 || headcount > 500) {
    throw new AppError(400, 'requiredHeadcount must be an integer between 1 and 500', 'VALIDATION_ERROR')
  }

  const timing = parseShiftTiming({ date, startTime, durationMinutes })

  const program = await db.program.findUnique({ where: { id: programId } })
  if (!program) {
    throw new AppError(404, 'Program not found', 'NOT_FOUND')
  }
  if (program.isArchived) {
    throw new AppError(400, 'Cannot create shifts in an archived program', 'PROGRAM_ARCHIVED')
  }

  const created = await db.$transaction(async (tx) => {
    const shift = await tx.shift.create({
      data: {
        programId,
        ...timing,
        location: cleanLocation,
        requiredHeadcount: headcount,
        fillState: 'OPEN',
      },
      include: {
        program: true,
        signups: true,
      },
    })

    await tx.shiftEvent.create({
      data: {
        shiftId: shift.id,
        actorId,
        eventType: 'CREATED',
        newState: 'OPEN',
        note: `Shift scheduled at ${cleanLocation} for ${timing.startTime} (${timing.durationMinutes} min).`,
      },
    })

    return shift
  })

  return formatShift(created, actorId)
}

export async function createRecurringShifts(db, actorId, payload) {
  const {
    programId,
    startDate,
    weeks,
    startTime,
    durationMinutes,
    location,
    requiredHeadcount,
    excludedDates = [],
  } = payload

  if (!programId) {
    throw new AppError(400, 'programId is required', 'VALIDATION_ERROR')
  }
  const weekCount = Number(weeks)
  if (!Number.isInteger(weekCount) || weekCount < 1 || weekCount > 52) {
    throw new AppError(400, 'weeks must be an integer between 1 and 52', 'VALIDATION_ERROR')
  }

  const cleanLocation = typeof location === 'string' ? location.trim() : ''
  if (cleanLocation.length < 2) {
    throw new AppError(400, 'Location must be at least 2 characters long', 'VALIDATION_ERROR')
  }
  const headcount = Number(requiredHeadcount)
  if (!Number.isInteger(headcount) || headcount < 1 || headcount > 500) {
    throw new AppError(400, 'requiredHeadcount must be an integer between 1 and 500', 'VALIDATION_ERROR')
  }

  const baseTiming = parseShiftTiming({ date: startDate, startTime, durationMinutes })

  const rawExclusions = Array.isArray(excludedDates)
    ? excludedDates
    : String(excludedDates || '')
        .split(/[\s,]+/)
        .map((s) => s.trim())
        .filter(Boolean)

  const holidaySet = new Set(rawExclusions.map((d) => formatUtcDate(normalizeUtcDate(d))))

  const program = await db.program.findUnique({ where: { id: programId } })
  if (!program) {
    throw new AppError(404, 'Program not found', 'NOT_FOUND')
  }
  if (program.isArchived) {
    throw new AppError(400, 'Cannot generate recurring shifts in an archived program', 'PROGRAM_ARCHIVED')
  }

  return db.$transaction(async (tx) => {
    const created = []
    const skippedHolidays = []
    const duplicates = []

    for (let w = 0; w < weekCount; w += 1) {
      const occDate = new Date(baseTiming.date.getTime() + w * 7 * 24 * 60 * 60 * 1000)
      const dateStr = formatUtcDate(occDate)

      if (holidaySet.has(dateStr)) {
        skippedHolidays.push({ date: dateStr, reason: 'Excluded holiday date' })
        continue
      }

      const occTiming = parseShiftTiming({
        date: dateStr,
        startTime: baseTiming.startTime,
        durationMinutes: baseTiming.durationMinutes,
      })

      const existingSameSlot = await tx.shift.findMany({
        where: {
          programId,
          deletedAt: null,
          date: occTiming.date,
          startTime: occTiming.startTime,
        },
      })

      const duplicate = existingSameSlot.find(
        (s) => s.location.trim().toLowerCase() === cleanLocation.toLowerCase()
      )
      if (duplicate) {
        duplicates.push({
          date: dateStr,
          startTime: occTiming.startTime,
          location: cleanLocation,
          existingShiftId: duplicate.id,
          reason: 'Shift already exists at the same program, date, time, and location',
        })
        continue
      }

      const shift = await tx.shift.create({
        data: {
          programId,
          ...occTiming,
          location: cleanLocation,
          requiredHeadcount: headcount,
          fillState: 'OPEN',
        },
        include: {
          program: true,
          signups: true,
        },
      })

      await tx.shiftEvent.create({
        data: {
          shiftId: shift.id,
          actorId,
          eventType: 'RECURRING_CREATED',
          newState: 'OPEN',
          note: `Generated via weekly recurring schedule (week ${w + 1} of ${weekCount}) at ${cleanLocation}.`,
        },
      })

      created.push(formatShift(shift, actorId))
    }

    return {
      createdCount: created.length,
      skippedHolidayCount: skippedHolidays.length,
      duplicateCount: duplicates.length,
      created,
      skippedHolidays,
      duplicates,
    }
  })
}

function escapeCsvCell(value) {
  let str = value === null || value === undefined ? '' : String(value)
  // Protect spreadsheet users against CSV formula injection.
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

export async function exportRosterCsv(db, query = {}) {
  const where = buildShiftFilterWhere(query)
  if (query.shiftId) {
    where.id = String(query.shiftId)
  }

  const shifts = await db.shift.findMany({
    where,
    orderBy: [{ startAt: 'asc' }],
    include: {
      program: true,
      signups: {
        include: { user: { select: { id: true, name: true, email: true, role: true } } },
      },
    },
  })

  const headers = [
    'Shift Date',
    'Start Time',
    'Duration (Minutes)',
    'Shift Hours',
    'Program',
    'Location',
    'Fill State',
    'Required Headcount',
    'Signed Up Count',
    'Volunteer Name',
    'Volunteer Email',
    'Volunteer Hours',
    'Signup Created At',
  ]

  const rows = [headers.map(escapeCsvCell).join(',')]

  for (const shift of shifts) {
    const hours = (shift.durationMinutes / 60).toFixed(2)
    const baseCols = [
      formatUtcDate(shift.date),
      shift.startTime,
      shift.durationMinutes,
      hours,
      shift.program?.name || '',
      shift.location,
      shift.fillState,
      shift.requiredHeadcount,
      shift.signups.length,
    ]

    if (shift.signups.length === 0) {
      rows.push([...baseCols, '(Unassigned)', '', '0.00', ''].map(escapeCsvCell).join(','))
    } else {
      for (const sig of shift.signups) {
        rows.push(
          [
            ...baseCols,
            sig.user?.name || '',
            sig.user?.email || '',
            hours,
            new Date(sig.createdAt).toISOString(),
          ]
            .map(escapeCsvCell)
            .join(',')
        )
      }
    }
  }

  return rows.join('\n')
}

export async function updateShift(db, actorId, shiftId, payload) {
  return db.$transaction(async (tx) => {
    await lockShiftRow(tx, shiftId)

    const existing = await tx.shift.findUnique({
      where: { id: shiftId },
      include: { program: true, signups: true },
    })
    if (!existing || existing.deletedAt) {
      throw new AppError(404, 'Shift not found', 'NOT_FOUND')
    }
    if (existing.fillState === 'CLOSED') {
      throw new AppError(400, 'Reopen a closed shift before editing its details', 'SHIFT_CLOSED')
    }

    const nextDate = payload.date ?? formatUtcDate(existing.date)
    const nextStartTime = payload.startTime ?? existing.startTime
    const nextDuration = payload.durationMinutes ?? existing.durationMinutes
    const timing = parseShiftTiming({
      date: nextDate,
      startTime: nextStartTime,
      durationMinutes: nextDuration,
    })

    const nextLocation =
      payload.location !== undefined ? String(payload.location).trim() : existing.location
    if (nextLocation.length < 2) {
      throw new AppError(400, 'Location must be at least 2 characters long', 'VALIDATION_ERROR')
    }

    const nextHeadcount =
      payload.requiredHeadcount !== undefined
        ? Number(payload.requiredHeadcount)
        : existing.requiredHeadcount
    if (!Number.isInteger(nextHeadcount) || nextHeadcount < 1 || nextHeadcount > 500) {
      throw new AppError(400, 'requiredHeadcount must be an integer between 1 and 500', 'VALIDATION_ERROR')
    }

    const signupCount = existing.signups.length
    if (nextHeadcount < signupCount) {
      throw new AppError(
        400,
        `Cannot reduce requiredHeadcount (${nextHeadcount}) below active signups (${signupCount})`,
        'HEADCOUNT_BELOW_SIGNUPS'
      )
    }

    const windowChanged =
      timing.startAt.getTime() !== new Date(existing.startAt).getTime() ||
      timing.endAt.getTime() !== new Date(existing.endAt).getTime()

    if (windowChanged && signupCount > 0) {
      const signedUpIds = existing.signups.map((s) => s.userId)
      const conflicting = await tx.signup.findMany({
        where: {
          userId: { in: signedUpIds },
          shift: {
            deletedAt: null,
            id: { not: existing.id },
            startAt: { lt: timing.endAt },
            endAt: { gt: timing.startAt },
          },
        },
        include: { user: { select: { name: true } } },
      })
      if (conflicting.length > 0) {
        throw new AppError(
          409,
          `Time update conflicts with an existing signup for ${conflicting[0].user?.name || 'a volunteer'}`,
          'SHIFT_OVERLAP'
        )
      }
    }

    const nextFillState = deriveFillState({
      currentFillState: existing.fillState,
      signupCount,
      requiredHeadcount: nextHeadcount,
    })

    const updated = await tx.shift.update({
      where: { id: shiftId },
      data: {
        ...timing,
        location: nextLocation,
        requiredHeadcount: nextHeadcount,
        fillState: nextFillState,
      },
      include: {
        program: true,
        signups: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
        },
      },
    })

    await tx.shiftEvent.create({
      data: {
        shiftId,
        actorId,
        eventType: 'UPDATED',
        note: `Updated shift details (${formatUtcDate(timing.date)} ${timing.startTime}, ${nextLocation}).`,
      },
    })

    if (nextFillState !== existing.fillState) {
      await tx.shiftEvent.create({
        data: {
          shiftId,
          actorId,
          eventType: 'STATUS_CHANGED',
          oldState: existing.fillState,
          newState: nextFillState,
          note: 'Fill state recalculated after headcount update.',
        },
      })
    }

    return formatShift(updated, actorId)
  })
}

export async function deleteShift(db, actorId, shiftId) {
  return db.$transaction(async (tx) => {
    await lockShiftRow(tx, shiftId)
    const existing = await tx.shift.findUnique({
      where: { id: shiftId },
      include: { signups: true },
    })
    if (!existing || existing.deletedAt) {
      throw new AppError(404, 'Shift not found', 'NOT_FOUND')
    }
    if (existing.signups.length > 0) {
      throw new AppError(
        400,
        'Cannot delete a shift with active signups; close it or remove signups first',
        'HAS_ACTIVE_SIGNUPS'
      )
    }

    await tx.shift.update({
      where: { id: shiftId },
      data: { deletedAt: new Date() },
    })

    await tx.shiftEvent.create({
      data: {
        shiftId,
        actorId,
        eventType: 'DELETED',
        oldState: existing.fillState,
        note: 'Shift soft-deleted by coordinator (audit history preserved).',
      },
    })

    return { deleted: true, id: shiftId }
  })
}

export async function closeShift(db, actorId, shiftId, note = null) {
  return db.$transaction(async (tx) => {
    await lockShiftRow(tx, shiftId)
    const existing = await tx.shift.findUnique({
      where: { id: shiftId },
      include: { program: true, signups: true },
    })
    if (!existing || existing.deletedAt) {
      throw new AppError(404, 'Shift not found', 'NOT_FOUND')
    }
    if (existing.fillState === 'CLOSED') {
      throw new AppError(400, 'Illegal transition: shift is already CLOSED', 'ILLEGAL_TRANSITION')
    }

    const updated = await tx.shift.update({
      where: { id: shiftId },
      data: { fillState: 'CLOSED', closedAt: new Date() },
      include: {
        program: true,
        signups: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
        },
      },
    })

    await tx.shiftEvent.create({
      data: {
        shiftId,
        actorId,
        eventType: 'CLOSED',
        oldState: existing.fillState,
        newState: 'CLOSED',
        note: typeof note === 'string' && note.trim() ? note.trim() : 'Shift closed by coordinator.',
      },
    })

    return formatShift(updated, actorId)
  })
}

export async function reopenShift(db, actorId, shiftId, note = null) {
  return db.$transaction(async (tx) => {
    await lockShiftRow(tx, shiftId)
    const existing = await tx.shift.findUnique({
      where: { id: shiftId },
      include: { program: true, signups: true },
    })
    if (!existing || existing.deletedAt) {
      throw new AppError(404, 'Shift not found', 'NOT_FOUND')
    }
    if (existing.fillState !== 'CLOSED') {
      throw new AppError(400, 'Illegal transition: only CLOSED shifts can be reopened', 'ILLEGAL_TRANSITION')
    }
    if (existing.program?.isArchived) {
      throw new AppError(400, 'Cannot reopen a shift in an archived program', 'PROGRAM_ARCHIVED')
    }

    const nextState = deriveFillState({
      currentFillState: 'OPEN',
      signupCount: existing.signups.length,
      requiredHeadcount: existing.requiredHeadcount,
    })

    const updated = await tx.shift.update({
      where: { id: shiftId },
      data: { fillState: nextState, closedAt: null },
      include: {
        program: true,
        signups: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
        },
      },
    })

    await tx.shiftEvent.create({
      data: {
        shiftId,
        actorId,
        eventType: 'REOPENED',
        oldState: 'CLOSED',
        newState: nextState,
        note: typeof note === 'string' && note.trim() ? note.trim() : `Shift reopened as ${nextState}.`,
      },
    })

    return formatShift(updated, actorId)
  })
}

export async function transitionShiftStatus(db, actorId, shiftId, { fillState, note }) {
  if (!VALID_FILL_STATES.includes(fillState)) {
    throw new AppError(400, 'Invalid fillState value', 'VALIDATION_ERROR')
  }
  if (fillState === 'CLOSED') {
    return closeShift(db, actorId, shiftId, note)
  }

  const existing = await db.shift.findUnique({
    where: { id: shiftId },
    include: { signups: true },
  })
  if (!existing || existing.deletedAt) {
    throw new AppError(404, 'Shift not found', 'NOT_FOUND')
  }

  if (existing.fillState === 'CLOSED') {
    const derived = deriveFillState({
      currentFillState: 'OPEN',
      signupCount: existing.signups.length,
      requiredHeadcount: existing.requiredHeadcount,
    })
    if (fillState !== derived) {
      throw new AppError(
        400,
        `Illegal transition: reopening this shift derives ${derived}, not ${fillState}`,
        'ILLEGAL_TRANSITION'
      )
    }
    return reopenShift(db, actorId, shiftId, note)
  }

  throw new AppError(
    400,
    'Illegal transition: OPEN, PARTIALLY_FILLED, and FILLED are derived automatically from signups',
    'ILLEGAL_TRANSITION'
  )
}

export async function signupForShift(db, actor, shiftId) {
  return db.$transaction(async (tx) => {
    await lockShiftRow(tx, shiftId)

    const shift = await tx.shift.findUnique({
      where: { id: shiftId },
      include: {
        program: true,
        signups: true,
      },
    })

    if (!shift || shift.deletedAt) {
      throw new AppError(404, 'Shift not found', 'NOT_FOUND')
    }
    if (shift.program?.isArchived) {
      throw new AppError(400, 'Cannot sign up for shifts in an archived program', 'PROGRAM_ARCHIVED')
    }
    if (shift.fillState === 'CLOSED') {
      throw new AppError(400, 'Cannot sign up for a closed shift', 'SHIFT_CLOSED')
    }

    const membership = await tx.programMembership.findUnique({
      where: {
        userId_programId: { userId: actor.id, programId: shift.programId },
      },
    })
    if (!membership) {
      throw new AppError(
        403,
        'You must be a member of this program before signing up for its shifts',
        'MEMBERSHIP_REQUIRED'
      )
    }

    if (shift.signups.some((s) => s.userId === actor.id)) {
      throw new AppError(409, 'You are already signed up for this shift', 'DUPLICATE_SIGNUP')
    }

    if (shift.signups.length >= shift.requiredHeadcount) {
      throw new AppError(409, 'This shift is already filled', 'SHIFT_FILLED')
    }

    const overlapping = await tx.signup.findMany({
      where: {
        userId: actor.id,
        shift: {
          deletedAt: null,
          id: { not: shift.id },
          startAt: { lt: shift.endAt },
          endAt: { gt: shift.startAt },
        },
      },
      include: {
        shift: { include: { program: true } },
      },
    })

    if (overlapping.length > 0) {
      const conflict = overlapping[0].shift
      throw new AppError(
        409,
        `Shift overlaps with your existing signup (${conflict.program?.name || 'Shift'} on ${formatUtcDate(conflict.date)} at ${conflict.startTime})`,
        'SHIFT_OVERLAP'
      )
    }

    await tx.signup.create({
      data: {
        shiftId: shift.id,
        userId: actor.id,
      },
    })

    const nextFillState = deriveFillState({
      currentFillState: shift.fillState,
      signupCount: shift.signups.length + 1,
      requiredHeadcount: shift.requiredHeadcount,
    })

    const updated = await tx.shift.update({
      where: { id: shift.id },
      data: { fillState: nextFillState },
      include: {
        program: true,
        signups: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
        },
      },
    })

    await tx.shiftEvent.create({
      data: {
        shiftId: shift.id,
        actorId: actor.id,
        eventType: 'SIGNUP_ADDED',
        note: `${actor.name} signed up for this shift.`,
      },
    })

    if (nextFillState !== shift.fillState) {
      await tx.shiftEvent.create({
        data: {
          shiftId: shift.id,
          actorId: actor.id,
          eventType: 'STATUS_CHANGED',
          oldState: shift.fillState,
          newState: nextFillState,
          note: `Fill state updated from ${shift.fillState} to ${nextFillState}.`,
        },
      })
    }

    return formatShift(updated, actor.id)
  })
}

export async function cancelSignup(db, actor, shiftId, targetUserId = actor.id) {
  if (targetUserId !== actor.id && actor.role !== 'COORDINATOR') {
    throw new AppError(403, 'You can only cancel your own signup', 'FORBIDDEN')
  }

  return db.$transaction(async (tx) => {
    await lockShiftRow(tx, shiftId)

    const shift = await tx.shift.findUnique({
      where: { id: shiftId },
      include: {
        program: true,
        signups: true,
      },
    })

    if (!shift || shift.deletedAt) {
      throw new AppError(404, 'Shift not found', 'NOT_FOUND')
    }
    if (shift.fillState === 'CLOSED') {
      throw new AppError(400, 'Cannot cancel a signup on a closed shift', 'SHIFT_CLOSED')
    }

    const existingSignup = shift.signups.find((s) => s.userId === targetUserId)
    if (!existingSignup) {
      throw new AppError(404, 'Signup not found for this shift', 'NOT_FOUND')
    }

    await tx.signup.delete({
      where: { shiftId_userId: { shiftId: shift.id, userId: targetUserId } },
    })

    const nextFillState = deriveFillState({
      currentFillState: shift.fillState,
      signupCount: shift.signups.length - 1,
      requiredHeadcount: shift.requiredHeadcount,
    })

    const updated = await tx.shift.update({
      where: { id: shift.id },
      data: { fillState: nextFillState },
      include: {
        program: true,
        signups: {
          include: { user: { select: { id: true, name: true, email: true, role: true } } },
        },
      },
    })

    await tx.shiftEvent.create({
      data: {
        shiftId: shift.id,
        actorId: actor.id,
        eventType: 'SIGNUP_CANCELLED',
        note:
          targetUserId === actor.id
            ? `${actor.name} cancelled their signup.`
            : `${actor.name} removed a volunteer signup.`,
        metadata: { cancelledUserId: targetUserId },
      },
    })

    if (nextFillState !== shift.fillState) {
      await tx.shiftEvent.create({
        data: {
          shiftId: shift.id,
          actorId: actor.id,
          eventType: 'STATUS_CHANGED',
          oldState: shift.fillState,
          newState: nextFillState,
          note: `Fill state updated from ${shift.fillState} to ${nextFillState}.`,
        },
      })
    }

    return formatShift(updated, actor.id)
  })
}

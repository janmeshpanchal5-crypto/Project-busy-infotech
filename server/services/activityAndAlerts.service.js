import { AppError } from '../utils/errors.js'
import { formatUtcDate } from '../utils/shiftDates.js'

const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000

export async function listActivityEvents(db, query = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || 1)
  const limit = Math.min(100, Math.max(1, Number.parseInt(query.limit, 10) || 25))

  const where = {}
  if (query.shiftId) where.shiftId = String(query.shiftId)
  if (query.eventType) where.eventType = String(query.eventType)
  if (query.programId) {
    where.shift = { programId: String(query.programId) }
  }

  const [total, items] = await Promise.all([
    db.shiftEvent.count({ where }),
    db.shiftEvent.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }],
      skip: (page - 1) * limit,
      take: limit,
      include: {
        actor: { select: { id: true, name: true, email: true, role: true } },
        shift: {
          include: { program: true },
        },
      },
    }),
  ])

  return {
    items: items.map((ev) => ({
      id: ev.id,
      shiftId: ev.shiftId,
      eventType: ev.eventType,
      oldState: ev.oldState,
      newState: ev.newState,
      note: ev.note,
      metadata: ev.metadata,
      createdAt: ev.createdAt,
      actor: ev.actor,
      shift: ev.shift
        ? {
            id: ev.shift.id,
            date: formatUtcDate(ev.shift.date),
            startTime: ev.shift.startTime,
            location: ev.shift.location,
            programName: ev.shift.program?.name,
          }
        : null,
    })),
    total,
    page,
    limit,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  }
}

export async function addCoordinatorNote(db, actorId, shiftId, note) {
  const cleanNote = typeof note === 'string' ? note.trim() : ''
  if (cleanNote.length < 2) {
    throw new AppError(400, 'Coordinator note must be at least 2 characters long', 'VALIDATION_ERROR')
  }

  const shift = await db.shift.findUnique({ where: { id: shiftId } })
  if (!shift || shift.deletedAt) {
    throw new AppError(404, 'Shift not found', 'NOT_FOUND')
  }

  return db.shiftEvent.create({
    data: {
      shiftId,
      actorId,
      eventType: 'COORDINATOR_NOTE',
      note: cleanNote,
    },
    include: {
      actor: { select: { id: true, name: true, email: true, role: true } },
    },
  })
}

export async function getUnderstaffedAlerts(db, userId, { now = new Date(), includeDismissed = false } = {}) {
  const windowEnd = new Date(now.getTime() + THREE_DAYS_MS)

  const [shifts, dismissals] = await Promise.all([
    db.shift.findMany({
      where: {
        deletedAt: null,
        program: { isArchived: false },
        fillState: { in: ['OPEN', 'PARTIALLY_FILLED'] },
        startAt: { gte: now, lte: windowEnd },
      },
      orderBy: [{ startAt: 'asc' }],
      include: {
        program: true,
        signups: true,
        events: {
          orderBy: { createdAt: 'desc' },
        },
      },
    }),
    db.alertDismissal.findMany({
      where: { userId },
    }),
  ])

  const dismissalByShift = new Map(dismissals.map((d) => [d.shiftId, d]))

  const activeAlerts = []
  const dismissedAlerts = []

  for (const shift of shifts) {
    const signupCount = shift.signups?.length || 0
    if (signupCount >= shift.requiredHeadcount) continue

    const dismissal = dismissalByShift.get(shift.id)
    const cancellationEvents = (shift.events || []).filter((e) => e.eventType === 'SIGNUP_CANCELLED')
    const latestCancellation = cancellationEvents[0] || null

    const reappearedAfterCancellation = Boolean(
      dismissal &&
        latestCancellation &&
        new Date(latestCancellation.createdAt).getTime() > new Date(dismissal.dismissedAt).getTime()
    )

    const isDismissed = Boolean(dismissal && !reappearedAfterCancellation)

    const alertPayload = {
      shiftId: shift.id,
      programId: shift.programId,
      programName: shift.program?.name,
      date: formatUtcDate(shift.date),
      startTime: shift.startTime,
      startAt: shift.startAt,
      location: shift.location,
      fillState: shift.fillState,
      signupCount,
      requiredHeadcount: shift.requiredHeadcount,
      shortfall: shift.requiredHeadcount - signupCount,
      isDismissed,
      dismissedAt: dismissal?.dismissedAt || null,
      reappearedAfterCancellation,
      latestCancellationAt: latestCancellation?.createdAt || null,
    }

    if (isDismissed) {
      dismissedAlerts.push(alertPayload)
    } else {
      activeAlerts.push(alertPayload)
    }
  }

  return {
    activeCount: activeAlerts.length,
    activeAlerts,
    ...(includeDismissed ? { dismissedAlerts } : {}),
  }
}

export async function dismissUnderstaffedAlert(db, userId, shiftId) {
  const shift = await db.shift.findUnique({ where: { id: shiftId } })
  if (!shift || shift.deletedAt) {
    throw new AppError(404, 'Shift not found', 'NOT_FOUND')
  }

  const now = new Date()
  const dismissal = await db.alertDismissal.upsert({
    where: { shiftId_userId: { shiftId, userId } },
    update: { dismissedAt: now },
    create: { shiftId, userId, dismissedAt: now },
  })

  return { dismissed: true, dismissal }
}

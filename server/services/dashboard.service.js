import { formatUtcDate } from '../utils/shiftDates.js'
import { getUnderstaffedAlerts } from './activityAndAlerts.service.js'

function getUtcWeekStart(date) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), 0, 0, 0, 0))
  const day = d.getUTCDay() // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day
  d.setUTCDate(d.getUTCDate() + diffToMonday)
  return d
}

export async function getDashboardData(db, user, now = new Date()) {
  const weekStart = getUtcWeekStart(now)
  const weekEnd = new Date(weekStart.getTime() + 7 * 24 * 60 * 60 * 1000 - 1)
  const eightWeeksStart = new Date(weekStart.getTime() - 7 * 7 * 24 * 60 * 60 * 1000)

  const [shifts, signups, programs, alertsResult] = await Promise.all([
    db.shift.findMany({
      where: { deletedAt: null, program: { isArchived: false } },
      include: {
        program: true,
        signups: true,
      },
    }),
    db.signup.findMany({
      where: {
        createdAt: { gte: eightWeeksStart },
      },
    }),
    db.program.findMany({
      where: { isArchived: false },
    }),
    user?.role === 'COORDINATOR'
      ? getUnderstaffedAlerts(db, user.id, { now })
      : Promise.resolve({ activeCount: 0, activeAlerts: [] }),
  ])

  const shiftsThisWeekList = shifts.filter((s) => {
    const t = new Date(s.startAt).getTime()
    return t >= weekStart.getTime() && t <= weekEnd.getTime()
  })

  const shiftsThisWeek = shiftsThisWeekList.length
  const openShiftsThisWeek = shiftsThisWeekList.filter(
    (s) => s.fillState === 'OPEN' || s.fillState === 'PARTIALLY_FILLED'
  ).length
  const closedShiftsThisWeek = shiftsThisWeekList.filter((s) => s.fillState === 'CLOSED').length
  const signupsThisWeek = signups.filter((sig) => {
    const t = new Date(sig.createdAt).getTime()
    return t >= weekStart.getTime() && t <= weekEnd.getTime()
  }).length

  // Fill-state breakdown across active shifts
  const stateLabels = [
    ['OPEN', 'Open'],
    ['PARTIALLY_FILLED', 'Partially Filled'],
    ['FILLED', 'Filled'],
    ['CLOSED', 'Closed'],
  ]
  const fillStateBreakdown = stateLabels.map(([state, label]) => ({
    state,
    label,
    count: shifts.filter((s) => s.fillState === state).length,
  }))

  // Program breakdown
  const programBreakdown = programs.map((prog) => {
    const progShifts = shifts.filter((s) => s.programId === prog.id)
    const requiredHeadcount = progShifts.reduce((acc, s) => acc + s.requiredHeadcount, 0)
    const signupCount = progShifts.reduce((acc, s) => acc + (s.signups?.length || 0), 0)
    const fillRatePercent =
      requiredHeadcount > 0 ? Math.min(100, Math.round((signupCount / requiredHeadcount) * 100)) : 0
    return {
      programId: prog.id,
      programName: prog.name,
      shiftCount: progShifts.length,
      signupCount,
      requiredHeadcount,
      fillRatePercent,
    }
  })

  // 8-week signup chart
  const eightWeekSignups = []
  for (let i = 0; i < 8; i += 1) {
    const bucketStart = new Date(eightWeeksStart.getTime() + i * 7 * 24 * 60 * 60 * 1000)
    const bucketEnd = new Date(bucketStart.getTime() + 7 * 24 * 60 * 60 * 1000)
    const count = signups.filter((sig) => {
      const t = new Date(sig.createdAt).getTime()
      return t >= bucketStart.getTime() && t < bucketEnd.getTime()
    }).length

    const dateStr = formatUtcDate(bucketStart)
    eightWeekSignups.push({
      weekStart: dateStr,
      label: dateStr.slice(5), // MM-DD
      signups: count,
    })
  }

  return {
    summary: {
      shiftsThisWeek,
      openShiftsThisWeek,
      signupsThisWeek,
      closedShiftsThisWeek,
      activeAlertsCount: alertsResult.activeCount,
    },
    fillStateBreakdown,
    programBreakdown,
    eightWeekSignups,
  }
}

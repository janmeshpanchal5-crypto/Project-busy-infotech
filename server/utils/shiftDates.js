import { AppError } from './errors.js'

const TIME_24H_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/
const DATE_ONLY_REGEX = /^\d{4}-\d{2}-\d{2}$/

export function normalizeUtcDate(input) {
  if (input instanceof Date && !Number.isNaN(input.getTime())) {
    return new Date(Date.UTC(input.getUTCFullYear(), input.getUTCMonth(), input.getUTCDate(), 0, 0, 0, 0))
  }
  if (typeof input === 'string') {
    const trimmed = input.trim()
    const datePart = trimmed.slice(0, 10)
    if (DATE_ONLY_REGEX.test(datePart)) {
      const [y, m, d] = datePart.split('-').map(Number)
      const dt = new Date(Date.UTC(y, m - 1, d, 0, 0, 0, 0))
      if (
        !Number.isNaN(dt.getTime()) &&
        dt.getUTCFullYear() === y &&
        dt.getUTCMonth() === m - 1 &&
        dt.getUTCDate() === d
      ) {
        return dt
      }
    }
  }
  throw new AppError(400, 'Invalid date; expected YYYY-MM-DD', 'VALIDATION_ERROR')
}

export function formatUtcDate(date) {
  const dt = new Date(date)
  return dt.toISOString().slice(0, 10)
}

export function parseShiftTiming({ date, startTime, durationMinutes }) {
  const normalizedDate = normalizeUtcDate(date)

  if (typeof startTime !== 'string' || !TIME_24H_REGEX.test(startTime.trim())) {
    throw new AppError(400, 'startTime must be in 24-hour HH:MM format', 'VALIDATION_ERROR')
  }
  const cleanTime = startTime.trim()
  const [hours, minutes] = cleanTime.split(':').map(Number)

  const duration = Number(durationMinutes)
  if (!Number.isInteger(duration) || duration <= 0 || duration > 1440) {
    throw new AppError(400, 'durationMinutes must be an integer between 1 and 1440', 'VALIDATION_ERROR')
  }

  const startAt = new Date(normalizedDate.getTime() + (hours * 60 + minutes) * 60 * 1000)
  const endAt = new Date(startAt.getTime() + duration * 60 * 1000)

  return {
    date: normalizedDate,
    startTime: cleanTime,
    durationMinutes: duration,
    startAt,
    endAt,
  }
}

export function deriveFillState({ currentFillState, signupCount, requiredHeadcount }) {
  if (currentFillState === 'CLOSED') {
    return 'CLOSED'
  }
  if (signupCount <= 0) {
    return 'OPEN'
  }
  if (signupCount < requiredHeadcount) {
    return 'PARTIALLY_FILLED'
  }
  return 'FILLED'
}

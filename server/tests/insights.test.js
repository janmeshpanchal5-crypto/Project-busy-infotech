import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import bcrypt from 'bcryptjs'
import { createApp } from '../app.js'
import { createMockDb } from './helpers/mockDb.js'

process.env.JWT_SECRET = 'test-secret-key-at-least-32-chars-long'

function futureDateStr(daysFromNow) {
  const d = new Date(Date.now() + daysFromNow * 24 * 60 * 60 * 1000)
  return d.toISOString().slice(0, 10)
}

async function setupWorld() {
  const db = createMockDb()
  const hash = await bcrypt.hash('Password123!', 10)
  await db.user.create({
    data: { name: 'Coord', email: 'coord@test.org', passwordHash: hash, role: 'COORDINATOR' },
  })
  const vol = await db.user.create({
    data: { name: 'Vol', email: 'vol@test.org', passwordHash: hash, role: 'VOLUNTEER' },
  })
  const program = await db.program.create({ data: { name: 'Senior Outreach' } })
  await db.programMembership.create({ data: { userId: vol.id, programId: program.id } })

  const app = createApp({ db })
  const login = async (email) =>
    (await request(app).post('/api/auth/login').send({ email, password: 'Password123!' })).body.token

  return {
    db,
    app,
    vol,
    program,
    coordToken: await login('coord@test.org'),
    volToken: await login('vol@test.org'),
  }
}

test('Dashboard & Activity: analytics summary, 8-week buckets, and coordinator notes', async () => {
  const { app, program, coordToken, volToken } = await setupWorld()

  const shiftRes = await request(app)
    .post('/api/shifts')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({
      programId: program.id,
      date: futureDateStr(1),
      startTime: '12:00',
      durationMinutes: 120,
      location: 'Senior Center',
      requiredHeadcount: 3,
    })
  const shiftId = shiftRes.body.shift.id

  await request(app)
    .post(`/api/shifts/${shiftId}/signup`)
    .set('Authorization', `Bearer ${volToken}`)

  // Volunteer cannot post coordinator note
  const volNote = await request(app)
    .post(`/api/shifts/${shiftId}/notes`)
    .set('Authorization', `Bearer ${volToken}`)
    .send({ note: 'Trying note' })
  assert.equal(volNote.status, 403)

  // Coordinator adds note
  const coordNote = await request(app)
    .post(`/api/shifts/${shiftId}/notes`)
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ note: 'Bring extra clipboards' })
  assert.equal(coordNote.status, 201)
  assert.equal(coordNote.body.event.eventType, 'COORDINATOR_NOTE')

  // Activity feed includes CREATED, SIGNUP_ADDED, STATUS_CHANGED, COORDINATOR_NOTE
  const actRes = await request(app)
    .get('/api/activity')
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(actRes.status, 200)
  const types = actRes.body.items.map((e) => e.eventType)
  assert.ok(types.includes('CREATED'))
  assert.ok(types.includes('SIGNUP_ADDED'))
  assert.ok(types.includes('COORDINATOR_NOTE'))

  // Dashboard endpoint returns summary, fill-state breakdown, program breakdown, and 8-week buckets
  const dashRes = await request(app)
    .get('/api/dashboard')
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(dashRes.status, 200)
  assert.equal(dashRes.body.eightWeekSignups.length, 8)
  assert.equal(dashRes.body.fillStateBreakdown.length, 4)
  assert.equal(dashRes.body.programBreakdown.length, 1)
  assert.equal(dashRes.body.programBreakdown[0].signupCount, 1)
})

test('Alerts: 3-day understaffed alerts support dismissal and reappear after cancellation', async () => {
  const { app, db, program, coordToken, volToken } = await setupWorld()

  // Near-term shift (within 3 days)
  const nearShiftRes = await request(app)
    .post('/api/shifts')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({
      programId: program.id,
      date: futureDateStr(1),
      startTime: '14:00',
      durationMinutes: 120,
      location: 'Oak Hall',
      requiredHeadcount: 3,
    })
  const nearShiftId = nearShiftRes.body.shift.id

  // Far-term shift (10 days away — should NOT alert)
  await request(app)
    .post('/api/shifts')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({
      programId: program.id,
      date: futureDateStr(10),
      startTime: '14:00',
      durationMinutes: 120,
      location: 'Far Hall',
      requiredHeadcount: 3,
    })

  // Volunteer signs up (still understaffed: 1/3)
  await request(app)
    .post(`/api/shifts/${nearShiftId}/signup`)
    .set('Authorization', `Bearer ${volToken}`)

  // Volunteer cannot access coordinator alerts
  const volAlerts = await request(app)
    .get('/api/alerts')
    .set('Authorization', `Bearer ${volToken}`)
  assert.equal(volAlerts.status, 403)

  // Coordinator sees 1 active alert
  const a1 = await request(app)
    .get('/api/alerts')
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(a1.status, 200)
  assert.equal(a1.body.activeCount, 1)
  assert.equal(a1.body.activeAlerts[0].shiftId, nearShiftId)

  // Dismiss alert
  const dismissRes = await request(app)
    .post(`/api/alerts/${nearShiftId}/dismiss`)
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(dismissRes.status, 200)

  // Backdate dismissal by 5 seconds so subsequent cancellation is strictly later even within same ms
  db._store.alertDismissals[0].dismissedAt = new Date(Date.now() - 5000)

  const a2 = await request(app)
    .get('/api/alerts?includeDismissed=true')
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(a2.body.activeCount, 0)
  assert.equal(a2.body.dismissedAlerts.length, 1)

  // Volunteer cancels signup -> alert must reappear!
  await request(app)
    .delete(`/api/shifts/${nearShiftId}/signup`)
    .set('Authorization', `Bearer ${volToken}`)

  const a3 = await request(app)
    .get('/api/alerts')
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(a3.body.activeCount, 1)
  assert.equal(a3.body.activeAlerts[0].reappearedAfterCancellation, true)
})

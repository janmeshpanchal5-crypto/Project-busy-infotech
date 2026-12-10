import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import bcrypt from 'bcryptjs'
import { createApp } from '../app.js'
import { createMockDb } from './helpers/mockDb.js'

process.env.JWT_SECRET = 'test-secret-key-at-least-32-chars-long'

async function setupWorld() {
  const db = createMockDb()
  const hash = await bcrypt.hash('Password123!', 10)
  const coord = await db.user.create({
    data: { name: 'Coord', email: 'coord@test.org', passwordHash: hash, role: 'COORDINATOR' },
  })
  const vol1 = await db.user.create({
    data: { name: 'Vol One', email: 'vol1@test.org', passwordHash: hash, role: 'VOLUNTEER' },
  })
  const vol2 = await db.user.create({
    data: { name: 'Vol Two', email: 'vol2@test.org', passwordHash: hash, role: 'VOLUNTEER' },
  })
  const outsider = await db.user.create({
    data: { name: 'Outsider', email: 'out@test.org', passwordHash: hash, role: 'VOLUNTEER' },
  })

  const program = await db.program.create({ data: { name: 'Food Bank' } })
  await db.programMembership.create({ data: { userId: vol1.id, programId: program.id } })
  await db.programMembership.create({ data: { userId: vol2.id, programId: program.id } })

  const app = createApp({ db })
  const login = async (email) =>
    (await request(app).post('/api/auth/login').send({ email, password: 'Password123!' })).body.token

  return {
    db,
    app,
    coord,
    vol1,
    vol2,
    outsider,
    program,
    coordToken: await login('coord@test.org'),
    vol1Token: await login('vol1@test.org'),
    vol2Token: await login('vol2@test.org'),
    outsiderToken: await login('out@test.org'),
  }
}

test('Shifts: lifecycle transitions, signup derivation, duplicate and membership guards', async () => {
  const { app, db, program, coordToken, vol1Token, vol2Token, outsiderToken } = await setupWorld()

  // Volunteer cannot create shift
  const volCreate = await request(app)
    .post('/api/shifts')
    .set('Authorization', `Bearer ${vol1Token}`)
    .send({
      programId: program.id,
      date: '2027-01-15',
      startTime: '09:00',
      durationMinutes: 120,
      location: 'Main Hall',
      requiredHeadcount: 2,
    })
  assert.equal(volCreate.status, 403)

  // Coordinator creates shift -> OPEN
  const createRes = await request(app)
    .post('/api/shifts')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({
      programId: program.id,
      date: '2027-01-15',
      startTime: '09:00',
      durationMinutes: 120,
      location: 'Main Hall',
      requiredHeadcount: 2,
    })
  assert.equal(createRes.status, 201)
  assert.equal(createRes.body.shift.fillState, 'OPEN')
  const shiftId = createRes.body.shift.id

  // Non-member cannot sign up
  const outsiderRes = await request(app)
    .post(`/api/shifts/${shiftId}/signup`)
    .set('Authorization', `Bearer ${outsiderToken}`)
  assert.equal(outsiderRes.status, 403)

  // First signup -> PARTIALLY_FILLED
  const s1 = await request(app)
    .post(`/api/shifts/${shiftId}/signup`)
    .set('Authorization', `Bearer ${vol1Token}`)
  assert.equal(s1.status, 201)
  assert.equal(s1.body.shift.fillState, 'PARTIALLY_FILLED')
  assert.equal(s1.body.shift.signupCount, 1)

  // Duplicate signup blocked
  const dup = await request(app)
    .post(`/api/shifts/${shiftId}/signup`)
    .set('Authorization', `Bearer ${vol1Token}`)
  assert.equal(dup.status, 409)

  // Reducing headcount below active signups blocked
  const badEdit = await request(app)
    .patch(`/api/shifts/${shiftId}`)
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ requiredHeadcount: 0 })
  assert.equal(badEdit.status, 400)

  // Second signup -> FILLED
  const s2 = await request(app)
    .post(`/api/shifts/${shiftId}/signup`)
    .set('Authorization', `Bearer ${vol2Token}`)
  assert.equal(s2.status, 201)
  assert.equal(s2.body.shift.fillState, 'FILLED')

  // Illegal manual status transition (cannot force OPEN when 2 signed up)
  const illegalStatus = await request(app)
    .patch(`/api/shifts/${shiftId}/status`)
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ fillState: 'OPEN' })
  assert.equal(illegalStatus.status, 400)

  // Close shift
  const closeRes = await request(app)
    .post(`/api/shifts/${shiftId}/close`)
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ note: 'All set' })
  assert.equal(closeRes.status, 200)
  assert.equal(closeRes.body.shift.fillState, 'CLOSED')
  assert.ok(closeRes.body.shift.closedAt)

  // Closing an already closed shift is illegal
  const closeAgain = await request(app)
    .post(`/api/shifts/${shiftId}/close`)
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(closeAgain.status, 400)

  // Cancel while closed is blocked
  const cancelClosed = await request(app)
    .delete(`/api/shifts/${shiftId}/signup`)
    .set('Authorization', `Bearer ${vol1Token}`)
  assert.equal(cancelClosed.status, 400)

  // Reopen restores derived state (FILLED because 2 signups exist)
  const reopenRes = await request(app)
    .post(`/api/shifts/${shiftId}/reopen`)
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(reopenRes.status, 200)
  assert.equal(reopenRes.body.shift.fillState, 'FILLED')

  // Cancel one signup -> back to PARTIALLY_FILLED
  const cancelRes = await request(app)
    .delete(`/api/shifts/${shiftId}/signup`)
    .set('Authorization', `Bearer ${vol1Token}`)
  assert.equal(cancelRes.status, 200)
  assert.equal(cancelRes.body.shift.fillState, 'PARTIALLY_FILLED')

  // Immutable events logged
  assert.ok(db._store.shiftEvents.some((e) => e.eventType === 'CREATED'))
  assert.ok(db._store.shiftEvents.some((e) => e.eventType === 'SIGNUP_ADDED'))
  assert.ok(db._store.shiftEvents.some((e) => e.eventType === 'CLOSED'))
  assert.ok(db._store.shiftEvents.some((e) => e.eventType === 'REOPENED'))
  assert.ok(db._store.shiftEvents.some((e) => e.eventType === 'SIGNUP_CANCELLED'))
})

test('Shifts: overlap prevention blocks overlapping intervals but allows back-to-back shifts', async () => {
  const { app, program, coordToken, vol1Token } = await setupWorld()

  const createShift = async (startTime, durationMinutes, location) => {
    const res = await request(app)
      .post('/api/shifts')
      .set('Authorization', `Bearer ${coordToken}`)
      .send({
        programId: program.id,
        date: '2027-02-10',
        startTime,
        durationMinutes,
        location,
        requiredHeadcount: 3,
      })
    return res.body.shift
  }

  const morning = await createShift('09:00', 120, 'Bay A') // 09:00 - 11:00
  const overlapping = await createShift('10:30', 90, 'Bay B') // 10:30 - 12:00 (overlaps!)
  const backToBack = await createShift('11:00', 60, 'Bay C') // 11:00 - 12:00 (adjacent, valid!)

  const r1 = await request(app)
    .post(`/api/shifts/${morning.id}/signup`)
    .set('Authorization', `Bearer ${vol1Token}`)
  assert.equal(r1.status, 201)

  const rOverlap = await request(app)
    .post(`/api/shifts/${overlapping.id}/signup`)
    .set('Authorization', `Bearer ${vol1Token}`)
  assert.equal(rOverlap.status, 409)
  assert.equal(rOverlap.body.code, 'SHIFT_OVERLAP')

  const rAdjacent = await request(app)
    .post(`/api/shifts/${backToBack.id}/signup`)
    .set('Authorization', `Bearer ${vol1Token}`)
  assert.equal(rAdjacent.status, 201)
})

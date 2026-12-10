import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import bcrypt from 'bcryptjs'
import { createApp } from '../app.js'
import { getJwtSecret } from '../middleware/auth.middleware.js'
import { createMockDb } from './helpers/mockDb.js'

test('Security: getJwtSecret rejects missing or weak secrets', () => {
  const prev = process.env.JWT_SECRET
  try {
    process.env.JWT_SECRET = 'short'
    assert.throws(() => getJwtSecret(), /at least 16 characters/)
    delete process.env.JWT_SECRET
    assert.throws(() => getJwtSecret(), /JWT_SECRET/)
  } finally {
    process.env.JWT_SECRET = prev || 'test-secret-key-at-least-32-chars-long'
  }
})

test('Security: headers, unauthenticated blocking, role matrix, and soft-delete history preservation', async () => {
  process.env.JWT_SECRET = 'test-secret-key-at-least-32-chars-long'
  const db = createMockDb()
  const hash = await bcrypt.hash('Password123!', 10)
  await db.user.create({
    data: { name: 'Coord', email: 'coord@test.org', passwordHash: hash, role: 'COORDINATOR' },
  })
  await db.user.create({
    data: { name: 'Vol', email: 'vol@test.org', passwordHash: hash, role: 'VOLUNTEER' },
  })
  const program = await db.program.create({ data: { name: 'Food Bank' } })

  const app = createApp({ db })
  const coordToken = (
    await request(app).post('/api/auth/login').send({ email: 'coord@test.org', password: 'Password123!' })
  ).body.token
  const volToken = (
    await request(app).post('/api/auth/login').send({ email: 'vol@test.org', password: 'Password123!' })
  ).body.token

  // Security headers present
  const health = await request(app).get('/api/health')
  assert.equal(health.headers['x-content-type-options'], 'nosniff')
  assert.equal(health.headers['x-frame-options'], 'DENY')
  assert.equal(health.headers['x-powered-by'], undefined)

  // Unauthenticated access denied
  for (const path of ['/api/programs', '/api/shifts', '/api/dashboard', '/api/activity', '/api/alerts']) {
    const r = await request(app).get(path)
    assert.equal(r.status, 401, `Expected 401 for unauthenticated GET ${path}`)
  }

  // Create shift as coordinator
  const shiftRes = await request(app)
    .post('/api/shifts')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({
      programId: program.id,
      date: '2027-05-01',
      startTime: '09:00',
      durationMinutes: 60,
      location: 'Main Room',
      requiredHeadcount: 2,
    })
  const shiftId = shiftRes.body.shift.id

  // Volunteer blocked from Coordinator endpoints
  const forbiddenRequests = [
    request(app).post('/api/programs').set('Authorization', `Bearer ${volToken}`).send({ name: 'X' }),
    request(app).post('/api/shifts').set('Authorization', `Bearer ${volToken}`).send({}),
    request(app).post('/api/shifts/recurring').set('Authorization', `Bearer ${volToken}`).send({}),
    request(app).get('/api/shifts/export/roster.csv').set('Authorization', `Bearer ${volToken}`),
    request(app).post(`/api/shifts/${shiftId}/notes`).set('Authorization', `Bearer ${volToken}`).send({ note: 'Hi' }),
    request(app).get('/api/alerts').set('Authorization', `Bearer ${volToken}`),
    request(app).post(`/api/alerts/${shiftId}/dismiss`).set('Authorization', `Bearer ${volToken}`),
    request(app).get('/api/auth/users').set('Authorization', `Bearer ${volToken}`),
  ]
  for (const reqPromise of forbiddenRequests) {
    const r = await reqPromise
    assert.equal(r.status, 403)
  }

  // Activity events have no mutation endpoints
  const delAct = await request(app)
    .delete('/api/activity')
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(delAct.status, 404)

  // Soft-deleting shift preserves immutable ShiftEvent rows and blocks future signups
  const delShift = await request(app)
    .delete(`/api/shifts/${shiftId}`)
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(delShift.status, 200)
  assert.ok(db._store.shiftEvents.some((e) => e.shiftId === shiftId && e.eventType === 'DELETED'))

  const getDeleted = await request(app)
    .get(`/api/shifts/${shiftId}`)
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(getDeleted.status, 404)
})

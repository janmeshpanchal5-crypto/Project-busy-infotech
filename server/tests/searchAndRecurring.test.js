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
  await db.user.create({
    data: { name: 'Coord', email: 'coord@test.org', passwordHash: hash, role: 'COORDINATOR' },
  })
  const vol = await db.user.create({
    data: { name: '=FormulaVol', email: 'vol@test.org', passwordHash: hash, role: 'VOLUNTEER' },
  })
  const p1 = await db.program.create({ data: { name: 'Food Bank' } })
  const p2 = await db.program.create({ data: { name: 'Senior Meals' } })
  await db.programMembership.create({ data: { userId: vol.id, programId: p1.id } })

  const app = createApp({ db })
  const login = async (email) =>
    (await request(app).post('/api/auth/login').send({ email, password: 'Password123!' })).body.token

  return {
    db,
    app,
    vol,
    p1,
    p2,
    coordToken: await login('coord@test.org'),
    volToken: await login('vol@test.org'),
  }
}

test('Shifts: server-side search, filtering, sorting, and pagination', async () => {
  const { app, p1, p2, coordToken, volToken } = await setupWorld()

  const seeds = [
    { programId: p1.id, date: '2027-03-01', startTime: '09:00', durationMinutes: 120, location: 'Warehouse Alpha', requiredHeadcount: 2 },
    { programId: p1.id, date: '2027-03-08', startTime: '09:00', durationMinutes: 120, location: 'Warehouse Beta', requiredHeadcount: 4 },
    { programId: p2.id, date: '2027-03-15', startTime: '14:00', durationMinutes: 90, location: 'Eastside Center', requiredHeadcount: 3 },
  ]
  const created = []
  for (const s of seeds) {
    const r = await request(app).post('/api/shifts').set('Authorization', `Bearer ${coordToken}`).send(s)
    created.push(r.body.shift)
  }

  // Volunteer signs up for first shift
  await request(app)
    .post(`/api/shifts/${created[0].id}/signup`)
    .set('Authorization', `Bearer ${volToken}`)

  // Search by location substring
  const searchRes = await request(app)
    .get('/api/shifts?q=warehouse&sortBy=date&sortDir=desc')
    .set('Authorization', `Bearer ${volToken}`)
  assert.equal(searchRes.status, 200)
  assert.equal(searchRes.body.total, 2)
  assert.equal(searchRes.body.items[0].location, 'Warehouse Beta')

  // Filter by fillState=PARTIALLY_FILLED
  const stateRes = await request(app)
    .get('/api/shifts?fillState=PARTIALLY_FILLED')
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(stateRes.body.total, 1)
  assert.equal(stateRes.body.items[0].id, created[0].id)

  // Pagination page=2&limit=2
  const pageRes = await request(app)
    .get('/api/shifts?page=2&limit=2')
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(pageRes.body.total, 3)
  assert.equal(pageRes.body.totalPages, 2)
  assert.equal(pageRes.body.items.length, 1)
})

test('Shifts: recurring weekly generation skips holidays, reports duplicates, and exports CSV with hours', async () => {
  const { app, p1, coordToken, volToken } = await setupWorld()

  // Pre-create week 2 so it is detected as a duplicate
  await request(app)
    .post('/api/shifts')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({
      programId: p1.id,
      date: '2027-04-08',
      startTime: '10:00',
      durationMinutes: 150,
      location: 'Bay A',
      requiredHeadcount: 3,
    })

  // Generate 4 weeks starting 2027-04-01, excluding 2027-04-15 (week 3)
  const recRes = await request(app)
    .post('/api/shifts/recurring')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({
      programId: p1.id,
      startDate: '2027-04-01',
      weeks: 4,
      startTime: '10:00',
      durationMinutes: 150,
      location: 'Bay A',
      requiredHeadcount: 3,
      excludedDates: ['2027-04-15'],
    })

  assert.equal(recRes.status, 201)
  assert.equal(recRes.body.createdCount, 2) // Apr 1 and Apr 22
  assert.equal(recRes.body.skippedHolidayCount, 1) // Apr 15
  assert.equal(recRes.body.duplicateCount, 1) // Apr 8
  assert.equal(recRes.body.skippedHolidays[0].date, '2027-04-15')
  assert.equal(recRes.body.duplicates[0].date, '2027-04-08')

  // Volunteer signs up for Apr 1 shift (2.5 hours = 150 minutes)
  const firstShiftId = recRes.body.created[0].id
  await request(app)
    .post(`/api/shifts/${firstShiftId}/signup`)
    .set('Authorization', `Bearer ${volToken}`)

  // Volunteer blocked from CSV export
  const volCsv = await request(app)
    .get('/api/shifts/export/roster.csv')
    .set('Authorization', `Bearer ${volToken}`)
  assert.equal(volCsv.status, 403)

  // Coordinator downloads CSV roster
  const csvRes = await request(app)
    .get('/api/shifts/export/roster.csv')
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(csvRes.status, 200)
  assert.match(csvRes.headers['content-type'], /text\/csv/)
  assert.match(csvRes.text, /Volunteer Hours/)
  assert.match(csvRes.text, /2\.50/)
  assert.match(csvRes.text, /'=FormulaVol/)
})

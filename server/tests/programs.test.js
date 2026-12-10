import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import bcrypt from 'bcryptjs'
import { createApp } from '../app.js'
import { createMockDb } from './helpers/mockDb.js'

process.env.JWT_SECRET = 'test-secret-key-at-least-32-chars-long'

async function seedActors(db) {
  const hash = await bcrypt.hash('Password123!', 10)
  const coord = await db.user.create({
    data: { name: 'Coord', email: 'coord@test.org', passwordHash: hash, role: 'COORDINATOR' },
  })
  const vol = await db.user.create({
    data: { name: 'Vol', email: 'vol@test.org', passwordHash: hash, role: 'VOLUNTEER' },
  })
  const app = createApp({ db })
  const coordLogin = await request(app).post('/api/auth/login').send({ email: 'coord@test.org', password: 'Password123!' })
  const volLogin = await request(app).post('/api/auth/login').send({ email: 'vol@test.org', password: 'Password123!' })
  return {
    app,
    coord,
    vol,
    coordToken: coordLogin.body.token,
    volToken: volLogin.body.token,
  }
}

test('Programs: Coordinator CRUD, archive, and restore rules', async () => {
  const db = createMockDb()
  const { app, coordToken, volToken } = await seedActors(db)

  // Volunteer blocked from creating
  const volCreate = await request(app)
    .post('/api/programs')
    .set('Authorization', `Bearer ${volToken}`)
    .send({ name: 'Food Bank' })
  assert.equal(volCreate.status, 403)

  // Coordinator creates program
  const createRes = await request(app)
    .post('/api/programs')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ name: 'Community Food Bank', description: 'Weekly food distribution' })
  assert.equal(createRes.status, 201)
  const programId = createRes.body.program.id

  // Duplicate active name rejected
  const dupRes = await request(app)
    .post('/api/programs')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ name: 'community food bank' })
  assert.equal(dupRes.status, 409)

  // Edit program
  const editRes = await request(app)
    .patch(`/api/programs/${programId}`)
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ description: 'Updated description' })
  assert.equal(editRes.status, 200)
  assert.equal(editRes.body.program.description, 'Updated description')

  // Archive program
  const archiveRes = await request(app)
    .post(`/api/programs/${programId}/archive`)
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(archiveRes.status, 200)
  assert.equal(archiveRes.body.program.isArchived, true)

  // Editing archived program fails
  const editArchived = await request(app)
    .patch(`/api/programs/${programId}`)
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ name: 'Should Fail' })
  assert.equal(editArchived.status, 400)

  // Restore program
  const restoreRes = await request(app)
    .post(`/api/programs/${programId}/restore`)
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(restoreRes.status, 200)
  assert.equal(restoreRes.body.program.isArchived, false)
})

test('Programs: membership management enforces authorization and uniqueness', async () => {
  const db = createMockDb()
  const { app, vol, coordToken, volToken } = await seedActors(db)

  const progRes = await request(app)
    .post('/api/programs')
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ name: 'Youth Literacy' })
  const programId = progRes.body.program.id

  // Volunteer cannot add members
  const volAdd = await request(app)
    .post(`/api/programs/${programId}/members`)
    .set('Authorization', `Bearer ${volToken}`)
    .send({ userId: vol.id })
  assert.equal(volAdd.status, 403)

  // Coordinator adds volunteer
  const addRes = await request(app)
    .post(`/api/programs/${programId}/members`)
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ userId: vol.id })
  assert.equal(addRes.status, 201)

  // Duplicate membership rejected
  const dupAdd = await request(app)
    .post(`/api/programs/${programId}/members`)
    .set('Authorization', `Bearer ${coordToken}`)
    .send({ userId: vol.id })
  assert.equal(dupAdd.status, 409)

  // List shows isMember: true for volunteer
  const listForVol = await request(app)
    .get('/api/programs')
    .set('Authorization', `Bearer ${volToken}`)
  assert.equal(listForVol.status, 200)
  assert.equal(listForVol.body.programs[0].isMember, true)

  // Coordinator removes volunteer
  const delRes = await request(app)
    .delete(`/api/programs/${programId}/members/${vol.id}`)
    .set('Authorization', `Bearer ${coordToken}`)
  assert.equal(delRes.status, 200)
})

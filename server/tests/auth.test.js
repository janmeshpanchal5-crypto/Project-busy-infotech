import test from 'node:test'
import assert from 'node:assert/strict'
import request from 'supertest'
import bcrypt from 'bcryptjs'
import { createApp } from '../app.js'
import { createMockDb } from './helpers/mockDb.js'

process.env.JWT_SECRET = 'test-secret-key-at-least-32-chars-long'

test('Auth: public registration hashes password, forces VOLUNTEER role, and prevents duplicate emails', async () => {
  const db = createMockDb()
  const app = createApp({ db })

  const res = await request(app).post('/api/auth/register').send({
    name: 'Jordan Patel',
    email: 'Jordan@Example.com',
    password: 'Password123!',
    role: 'COORDINATOR', // Should be ignored!
  })

  assert.equal(res.status, 201)
  assert.ok(res.body.token)
  assert.equal(res.body.user.email, 'jordan@example.com')
  assert.equal(res.body.user.role, 'VOLUNTEER')
  assert.equal(res.body.user.passwordHash, undefined)

  const stored = db._store.users[0]
  assert.notEqual(stored.passwordHash, 'Password123!')
  assert.equal(await bcrypt.compare('Password123!', stored.passwordHash), true)

  const dupRes = await request(app).post('/api/auth/register').send({
    name: 'Jordan Two',
    email: 'jordan@example.com',
    password: 'Password123!',
  })
  assert.equal(dupRes.status, 409)
})

test('Auth: login validates password, rejects invalid credentials, and /me enforces JWT', async () => {
  const db = createMockDb()
  const app = createApp({ db })

  await request(app).post('/api/auth/register').send({
    name: 'Maya Chen',
    email: 'maya@example.com',
    password: 'Password123!',
  })

  const badLogin = await request(app).post('/api/auth/login').send({
    email: 'maya@example.com',
    password: 'WrongPassword',
  })
  assert.equal(badLogin.status, 401)

  const goodLogin = await request(app).post('/api/auth/login').send({
    email: 'maya@example.com',
    password: 'Password123!',
  })
  assert.equal(goodLogin.status, 200)
  assert.ok(goodLogin.body.token)
  assert.equal(goodLogin.body.user.passwordHash, undefined)

  const noAuth = await request(app).get('/api/auth/me')
  assert.equal(noAuth.status, 401)

  const meRes = await request(app)
    .get('/api/auth/me')
    .set('Authorization', `Bearer ${goodLogin.body.token}`)
  assert.equal(meRes.status, 200)
  assert.equal(meRes.body.user.email, 'maya@example.com')
})

test('Auth: server-side role guard blocks Volunteers from Coordinator endpoints', async () => {
  const db = createMockDb()
  const app = createApp({ db })

  const volRes = await request(app).post('/api/auth/register').send({
    name: 'Vol User',
    email: 'vol@example.com',
    password: 'Password123!',
  })

  const coordHash = await bcrypt.hash('Password123!', 10)
  const coord = await db.user.create({
    data: {
      name: 'Coord User',
      email: 'coord@example.com',
      passwordHash: coordHash,
      role: 'COORDINATOR',
    },
  })

  const coordLogin = await request(app).post('/api/auth/login').send({
    email: 'coord@example.com',
    password: 'Password123!',
  })

  const forbiddenRes = await request(app)
    .get('/api/auth/users')
    .set('Authorization', `Bearer ${volRes.body.token}`)
  assert.equal(forbiddenRes.status, 403)

  const allowedRes = await request(app)
    .get('/api/auth/users')
    .set('Authorization', `Bearer ${coordLogin.body.token}`)
  assert.equal(allowedRes.status, 200)
  assert.equal(allowedRes.body.users.length, 2)

  // Coordinator cannot self-demote
  const selfDemoteRes = await request(app)
    .patch(`/api/auth/users/${coord.id}/role`)
    .set('Authorization', `Bearer ${coordLogin.body.token}`)
    .send({ role: 'VOLUNTEER' })
  assert.equal(selfDemoteRes.status, 400)
})

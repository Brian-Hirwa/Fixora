import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import jwt from 'jsonwebtoken'
import {
  ADMIN,
  MISSING_ID,
  STAFF_SARAH,
  TECH_ALEX,
  TEST_JWT_SECRET,
  authHeader,
  createHarness,
  tokenFor,
  type Harness,
} from './helpers/harness.js'

let h: Harness

beforeAll(async () => {
  h = await createHarness()
}, 120_000)

afterAll(async () => {
  await h?.close()
})

describe('GET /api/health', () => {
  it('needs no token and reports the database as reachable', async () => {
    const response = await h.request.get('/api/health')

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      status: 'ok',
      database: { reachable: true },
    })
    expect(response.body.database.latencyMs).toBeTypeOf('number')
  })

  it('returns a request id that the client can quote in a bug report', async () => {
    const response = await h.request.get('/api/health')
    expect(response.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
  })
})

describe('authentication', () => {
  it('rejects a request with no Authorization header', async () => {
    const response = await h.request.get('/api/repairs')

    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('UNAUTHENTICATED')
    expect(response.body.error.message).toContain('Bearer')
  })

  it('rejects a header that is not a bearer scheme', async () => {
    const response = await h.request.get('/api/repairs').set('Authorization', 'Basic abc123')

    expect(response.status).toBe(401)
    expect(response.body.error.code).toBe('UNAUTHENTICATED')
  })

  it('rejects a malformed token', async () => {
    const response = await h.request.get('/api/repairs').set('Authorization', 'Bearer not-a-jwt')

    expect(response.status).toBe(401)
    expect(response.body.error.message).toBe('The access token is not valid.')
  })

  it('rejects a token signed with the wrong secret', async () => {
    const forged = jwt.sign({ sub: ADMIN, aud: 'authenticated' }, 'a-different-secret', {
      algorithm: 'HS256',
      expiresIn: '1h',
    })

    const response = await h.request.get('/api/repairs').set('Authorization', `Bearer ${forged}`)

    expect(response.status).toBe(401)
    expect(response.body.error.message).toBe('The access token is not valid.')
  })

  it('rejects an expired token with a message that says so', async () => {
    const expired = tokenFor(ADMIN, { expiresIn: '-10s' })

    const response = await h.request.get('/api/repairs').set('Authorization', `Bearer ${expired}`)

    expect(response.status).toBe(401)
    expect(response.body.error.message).toContain('expired')
  })

  it('rejects an unsigned ("alg: none") token rather than trusting its claims', async () => {
    // The classic JWT failure: a verifier that honours the algorithm named in
    // the token lets anyone mint an admin. requireAuth pins HS256.
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url')
    const payload = Buffer.from(
      JSON.stringify({ sub: ADMIN, aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 600 }),
    ).toString('base64url')

    const response = await h.request
      .get('/api/repairs')
      .set('Authorization', `Bearer ${header}.${payload}.`)

    expect(response.status).toBe(401)
  })

  it('rejects a token for the wrong audience', async () => {
    const wrongAudience = jwt.sign(
      { sub: ADMIN, aud: 'some-other-service' },
      TEST_JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '1h' },
    )

    const response = await h.request
      .get('/api/repairs')
      .set('Authorization', `Bearer ${wrongAudience}`)

    expect(response.status).toBe(401)
  })

  it('rejects a validly signed token whose user has no CampusFix profile', async () => {
    const response = await h.request.get('/api/repairs').set(...authHeader(MISSING_ID))

    expect(response.status).toBe(401)
    // Distinguished from a bad token on purpose: the fix is to provision a
    // profile, not to sign in again.
    expect(response.body.error.message).toContain('No CampusFix profile exists')
  })

  it('accepts a valid token', async () => {
    const response = await h.request.get('/api/repairs').set(...authHeader(STAFF_SARAH))
    expect(response.status).toBe(200)
  })
})

describe('GET /api/me', () => {
  it('resolves the token to the caller profile, with the role the API enforces', async () => {
    const response = await h.request.get('/api/me').set(...authHeader(TECH_ALEX))

    expect(response.status).toBe(200)
    expect(response.body).toMatchObject({
      id: TECH_ALEX,
      email: 'a.rivera@campus.edu',
      fullName: 'Alex Rivera',
      role: 'technician',
    })
  })

  it('takes the role from the profiles table, not from a claim in the token', async () => {
    // A token claiming to be an admin changes nothing: the role is read from
    // the database row the subject points at.
    const liar = jwt.sign(
      { sub: STAFF_SARAH, aud: 'authenticated', role: 'admin', user_role: 'admin' },
      TEST_JWT_SECRET,
      { algorithm: 'HS256', expiresIn: '1h' },
    )

    const me = await h.request.get('/api/me').set('Authorization', `Bearer ${liar}`)
    expect(me.body.role).toBe('staff')

    // And the claim buys no admin-only access either.
    const forbidden = await h.request
      .delete(`/api/repairs/${'f0000000-0000-4000-8000-000000000001'}`)
      .set('Authorization', `Bearer ${liar}`)
    expect(forbidden.status).toBe(403)
  })
})

describe('role gates', () => {
  it('refuses an admin-only route to staff, naming the required role', async () => {
    const response = await h.request
      .post('/api/assets')
      .set(...authHeader(STAFF_SARAH))
      .send({ name: 'Test bench', category: 'Furniture', building: 'Block A', room: 'Room 1' })

    expect(response.status).toBe(403)
    expect(response.body.error.code).toBe('FORBIDDEN')
    expect(response.body.error.message).toContain('admin')
    expect(response.body.error.message).toContain('staff')
  })

  it('refuses an admin-only route to a technician', async () => {
    const response = await h.request
      .post('/api/assets')
      .set(...authHeader(TECH_ALEX))
      .send({ name: 'Test bench', category: 'Furniture', building: 'Block A', room: 'Room 1' })

    expect(response.status).toBe(403)
  })

  it('allows an admin through', async () => {
    const response = await h.request
      .post('/api/assets')
      .set(...authHeader(ADMIN))
      .send({ name: 'Test bench', category: 'Furniture', building: 'Block A', room: 'Room 1' })

    expect(response.status).toBe(201)
  })
})

describe('unknown routes', () => {
  it('returns the documented error shape, pointing at the documentation', async () => {
    const response = await h.request.get('/api/nope').set(...authHeader(ADMIN))

    expect(response.status).toBe(404)
    expect(response.body.error.code).toBe('NOT_FOUND')
    expect(response.body.error.message).toContain('/api/docs')
  })
})

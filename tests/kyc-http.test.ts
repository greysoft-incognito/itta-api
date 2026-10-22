import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { KycProfile } from 'src/app/models/KycProfile'
import { KycVerification } from 'src/app/models/KycVerification'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const cleanups: Array<() => Promise<void>> = []

async function user(role: 'client' | 'tailor') {
  const model = await new User()
    .fill({
      firstName: 'Kyc',
      lastName: role,
      email: `kyc-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role,
    })
    .save()
  // The runtime profile owns the KYC, so every user needs one (as register creates).
  const profile = await model.profile().with('user').make().save()

  cleanups.push(async () => {
    await KycProfile.query()
      .where({ ownerType: profile.constructor.name, ownerId: profile.id })
      .delete()
    await KycVerification.query().where({ userId: model.id }).delete()
    await profile.delete()
    await User.query().where({ id: model.id }).delete()
  })

  return { token: (await auth.create(model)).token, model }
}

/** Run a step to approval via the local provider: open a session, then reconcile it. */
/** Seed a provider session row for a step directly, at a given status. */
async function seedSession(
  userId: string,
  status: 'in_review' | 'declined' | 'expired',
  step: 'identity' | 'address' = 'identity',
) {
  const row = await new KycVerification()
    .fill(
      KycVerification.providerSessionPayload({
        userId,
        step,
        vendorData: userId,
        callback: 'https://x/cb',
        session: {
          provider: 'local',
          providerSessionId: `local-${step}-${randomUUID()}`,
          sessionToken: 'tok',
          verificationUrl: null,
          status: 'in_progress',
        },
      }) as never,
    )
    .save()

  await KycVerification.query().where({ id: row.id }).update({ status })

  return row
}

async function verifyStep(token: string, step: 'identity' | 'address') {
  const open = await apiRequest(app).post('/api/me/kyc/sessions').auth(token).send({ step })

  expect([200, 201], open.text).toContain(open.status)
  const sessionId = open.body.data.sessionId as string

  const done = await apiRequest(app).put(`/api/me/kyc/sessions/${sessionId}`).auth(token).send({})

  expect(done.status, done.text).toBe(200)

  return done.body.data
}

describe('KYC HTTP (provider sessions)', () => {
  afterEach(async () => {
    for (const fn of cleanups) await fn()
    cleanups.length = 0
  })

  it('defaults to unverified and reports the active provider + empty steps', async () => {
    const { token } = await user('client')
    const res = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(res.status).toBe(200)
    expect(res.body.data).toMatchObject({ tier: 0, status: 'unverified', provider: 'local' })
    expect(res.body.data.steps).toMatchObject({ identity: null, address: null })
  })

  it('opens an identity session with a client token, then reconciles to Tier 1', async () => {
    const { token } = await user('client')

    const open = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })

    expect(open.status).toBe(201)
    expect(open.body.data).toMatchObject({
      step: 'identity',
      provider: 'local',
      status: 'in_progress',
    })
    expect(open.body.data.sessionToken).toBeTruthy()

    await apiRequest(app)
      .put(`/api/me/kyc/sessions/${open.body.data.sessionId}`)
      .auth(token)
      .send({})

    const status = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(status.body.data).toMatchObject({ tier: 1, status: 'verified' })
    expect(status.body.data.steps.identity).toMatchObject({ status: 'approved', step: 'identity' })
  })

  it('grants Tier 2 once address is verified on top of identity', async () => {
    const { token } = await user('tailor')

    await verifyStep(token, 'identity')
    await verifyStep(token, 'address')

    const status = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(status.body.data).toMatchObject({ tier: 2, status: 'verified' })
  })

  it('reuses an in-progress session instead of opening a second one', async () => {
    const { token } = await user('client')

    const first = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })

    expect(first.status).toBe(201)
    const again = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })

    expect(again.status).toBe(200)
    expect(again.body.data.sessionId).toBe(first.body.data.sessionId)
  })

  it('shows back what was verified: the legal name, birth date and address', async () => {
    const { token, model } = await user('client')
    const profile = await ClientProfile.query().where({ userId: model.id }).firstOrFail()

    await profile
      .kyc()
      .make()
      .fill({
        tier: 2,
        status: 'verified',
        legalName: 'Ngozi Amaka Eze',
        dateOfBirth: '1988-03-03',
        addressLine1: '7 Market Road',
        city: 'Ogidi',
        state: 'Anambra',
        verifiedAt: new Date().toISOString(),
      } as never)
      .save()

    const me = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(me.body.data).toMatchObject({
      tier: 2,
      legalName: 'Ngozi Amaka Eze',
      dateOfBirth: '1988-03-03',
      address: { line1: '7 Market Road', city: 'Ogidi', state: 'Anambra' },
    })
  })

  it('refuses to open an address session before identity is verified', async () => {
    const { token } = await user('client')

    const res = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'address' })

    expect(res.status).toBe(422)
    expect(res.body.message).toBe('Verify your identity before your address.')
    const status = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(status.body.data.tier).toBe(0)
    expect(status.body.data.steps.address).toBeNull()
  })

  it('recreates the session on an explicit refresh (deletes the stale row)', async () => {
    const { token, model } = await user('client')

    const first = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })
    const refreshed = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity', refresh: true })

    expect(refreshed.status).toBe(201)
    expect(refreshed.body.data.sessionId).not.toBe(first.body.data.sessionId)
    // The expired/refreshed row is deleted, not left lying around.
    const rows = await KycVerification.query().where({ userId: model.id, step: 'identity' }).count()

    expect(Number(rows)).toBe(1)
  })

  it('recreates the session when the PROVIDER reports it expired on reconcile', async () => {
    // Expiry is the provider's call (Arkyc raises `session_expired`); the local
    // provider mimics it for an id carrying `expired`. The controller must then
    // delete the dead session and hand back a fresh one.
    const { token, model } = await user('client')

    const staleId = `local-identity-expired-${randomUUID()}`

    await new KycVerification()
      .fill(
        KycVerification.providerSessionPayload({
          userId: model.id,
          step: 'identity',
          vendorData: model.id,
          callback: 'https://x/cb',
          session: {
            provider: 'local',
            providerSessionId: staleId,
            sessionToken: 'tok-1',
            verificationUrl: null,
            status: 'in_progress',
          },
        }) as never,
      )
      .save()

    const res = await apiRequest(app).put(`/api/me/kyc/sessions/${staleId}`).auth(token).send({})

    expect(res.status, res.text).toBe(201)
    expect(res.body.data.sessionId).not.toBe(staleId)
    expect(res.body.data.sessionToken).toBeTruthy()

    // Old expired row gone; only the fresh one remains (so it never eats an attempt).
    const remaining = (
      await KycVerification.query().where({ userId: model.id, step: 'identity' }).get()
    ).all()

    expect(remaining.map((r) => r.providerSessionId)).toEqual([res.body.data.sessionId])
  })

  it('rejects an unknown step', async () => {
    const { token } = await user('client')
    const bad = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'facial' })

    expect(bad.status).toBe(422)
  })

  it('refuses to throw away a session that is already under review', async () => {
    const { token, model } = await user('client')
    const reviewing = await seedSession(model.id, 'in_review')

    const res = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity', refresh: true })

    expect(res.status, res.text).toBe(409)

    const still = await KycVerification.query().where({ id: reviewing.id }).first()

    expect(still?.status).toBe('in_review')
  })

  it('only counts declined verdicts toward the per-step attempt cap', async () => {
    const { token, model } = await user('client')

    for (let i = 0; i < 3; i++) await seedSession(model.id, 'expired')

    const afterExpiries = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })

    expect(afterExpiries.status, afterExpiries.text).toBe(201)

    await KycVerification.query().where({ userId: model.id }).delete()
    for (let i = 0; i < 3; i++) await seedSession(model.id, 'declined')

    const afterDeclines = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })

    expect(afterDeclines.status).toBe(423)
  })
})

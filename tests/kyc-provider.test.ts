import { afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { KycProfile } from 'src/app/models/KycProfile'
import { KycProviderException } from 'src/app/support/kyc'
import { KycProviderManager } from 'src/app/support/kyc'
import { KycVerification } from 'src/app/models/KycVerification'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { normalizeKycStatus } from 'src/app/support/kyc'
import { randomUUID } from 'node:crypto'

const cleanups: Array<() => Promise<void>> = []

async function client() {
  const model = await new User()
    .fill({
      firstName: 'Prov',
      lastName: 'Ider',
      email: `prov-${randomUUID()}@example.com`,
      password: await Hash.make('password123'),
      role: 'client',
    })
    .save()
  const profile = await new ClientProfile().fill({ userId: model.id }).save()

  cleanups.push(async () => {
    await KycProfile.query().where({ ownerType: 'ClientProfile', ownerId: profile.id }).delete()
    await KycVerification.query().where({ userId: model.id }).delete()
    await ClientProfile.query().where({ id: profile.id }).delete()
    await User.query().where({ id: model.id }).delete()
  })

  return { model, token: (await auth.create(model)).token }
}

describe('KYC provider subsystem', () => {
  afterEach(async () => {
    for (const fn of cleanups) await fn()
    cleanups.length = 0
  })

  it('registers arkyc + local and resolves each by name', () => {
    expect(KycProviderManager.registeredProviders().sort()).toEqual(['arkyc', 'local'])
    expect(KycProviderManager.resolve('local').name).toBe('local')
    expect(KycProviderManager.resolve('arkyc').name).toBe('arkyc')
    // The default provider (config-driven) is exercised over HTTP, where the
    // `provider: 'local'` field on GET /me/kyc asserts it resolves to local.
  })

  it('throws a typed error for an unregistered provider', () => {
    expect(() => KycProviderManager.resolve('didit')).toThrow(KycProviderException)
  })

  it('normalizes the provider status zoo to the canonical lifecycle', () => {
    expect(normalizeKycStatus('successful')).toBe('approved')
    expect(normalizeKycStatus('rejected')).toBe('declined')
    expect(normalizeKycStatus('requires_review')).toBe('in_review')
    expect(normalizeKycStatus('processing')).toBe('in_progress')
    expect(normalizeKycStatus('kyc_expired')).toBe('expired')
    // Arkyc's per-stage statuses mean the person is still mid-flow, not under review.
    expect(normalizeKycStatus('document_submitted')).toBe('in_progress')
    expect(normalizeKycStatus('liveness_submitted')).toBe('in_progress')
    // A concluded final_decision outweighs a lingering review signal.
    expect(
      normalizeKycStatus({ auto_decision: 'requires_review', final_decision: 'approved' }),
    ).toBe('approved')
  })

  it('applies an approving webhook to the person tier', async () => {
    const { model, token } = await client()
    const open = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })
    const sessionId = open.body.data.sessionId as string

    const hook = await apiRequest(app)
      .post('/api/webhooks/kyc')
      .send({ session_id: sessionId, status: 'approved' })

    expect(hook.status, hook.text).toBe(202)

    const verification = await KycVerification.query()
      .where({ providerSessionId: sessionId })
      .firstOrFail()

    expect(verification.status).toBe('approved')

    const me = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(me.body.data).toMatchObject({ tier: 1, status: 'verified' })
    void model
  })

  it('records a declining webhook without granting a tier', async () => {
    const { token } = await client()
    const open = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })
    const sessionId = open.body.data.sessionId as string

    const hook = await apiRequest(app)
      .post('/api/webhooks/kyc')
      .send({ session_id: sessionId, status: 'declined', decision_reason: 'no match' })

    expect(hook.status).toBe(202)

    const verification = await KycVerification.query()
      .where({ providerSessionId: sessionId })
      .firstOrFail()

    expect(verification.status).toBe('declined')

    const me = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(me.body.data.tier).toBe(0)
  })

  it('accepts a webhook for an unknown session without error', async () => {
    const hook = await apiRequest(app)
      .post('/api/webhooks/kyc')
      .send({ session_id: 'nope', status: 'approved' })

    expect(hook.status).toBe(202)
    expect(hook.body.message).toContain('unknown')
  })

  it('keeps a mid-flow webhook in progress so the person is never stuck "in review"', async () => {
    const { token } = await client()
    const open = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })
    const sessionId = open.body.data.sessionId as string

    await apiRequest(app)
      .post('/api/webhooks/kyc')
      .send({ session_id: sessionId, status: 'document_submitted' })

    const me = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(me.body.data.steps.identity.status).toBe('in_progress')
  })

  it('ignores a late, out-of-order webhook after the verdict', async () => {
    const { token } = await client()
    const open = await apiRequest(app)
      .post('/api/me/kyc/sessions')
      .auth(token)
      .send({ step: 'identity' })
    const sessionId = open.body.data.sessionId as string

    await apiRequest(app)
      .post('/api/webhooks/kyc')
      .send({ session_id: sessionId, status: 'approved' })
    const late = await apiRequest(app)
      .post('/api/webhooks/kyc')
      .send({ session_id: sessionId, status: 'processing' })

    expect(late.status).toBe(202)
    expect(late.body.message).toContain('stale')

    const verification = await KycVerification.query()
      .where({ providerSessionId: sessionId })
      .firstOrFail()

    expect(verification.status).toBe('approved')
    expect(verification.decidedAt).toBeTruthy()

    const me = await apiRequest(app).get('/api/me/kyc').auth(token)

    expect(me.body.data).toMatchObject({ tier: 1, status: 'verified' })
  })
})

import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { KycProfile } from 'src/app/models/KycProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const cleanups: Array<() => Promise<void>> = []

async function user (role: 'client' | 'creator') {
    const model = await new User().fill({
        firstName: 'Kyc', lastName: role, email: `kyc-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    // The runtime profile owns the KYC, so every user needs one (as register creates).
    const profile = await model.profile().with('user').make().save()

    cleanups.push(async () => {
        await KycProfile.query().where({ ownerType: profile.constructor.name, ownerId: profile.id }).delete()
        await profile.delete()
        await User.query().where({ id: model.id }).delete()
    })

    return { token: (await auth.create(model)).token, model }
}

const TIER1 = { legalName: 'Ada Obi', dateOfBirth: '1995-04-02', nin: '12345678901', phone: '08012345678', selfieUrl: 'data:image/png;base64,xxx' }

describe('KYC HTTP', () => {
    afterEach(async () => {
        for (const fn of cleanups) await fn()
        cleanups.length = 0
    })

    it('defaults to unverified', async () => {
        const { token } = await user('client')
        const res = await apiRequest(app).get('/api/me/kyc').auth(token)
        expect(res.status).toBe(200)
        expect(res.body.data).toMatchObject({ tier: 0, status: 'unverified' })
    })

    it('verifies Tier 1, then Tier 2, and marks the phone verified', async () => {
        const { token, model } = await user('client')

        const t1 = await apiRequest(app).post('/api/me/kyc/tier-1').auth(token).send(TIER1)
        expect([200, 201]).toContain(t1.status)
        expect(t1.body.data).toMatchObject({ tier: 1, status: 'verified', rejectionReason: null })

        const fresh = await User.query().findOrFail(model.id)
        expect(String(fresh.phone)).toContain('8012345678')
        expect(fresh.phoneVerifiedAt).toBeTruthy()

        const t2 = await apiRequest(app).post('/api/me/kyc/tier-2').auth(token)
            .send({ bvn: '22345678901', addressLine1: '1 Marina', city: 'Lagos', state: 'Lagos' })
        expect([200, 201]).toContain(t2.status)
        expect(t2.body.data).toMatchObject({ tier: 2, status: 'verified', bvn: '22345678901' })
    })

    it('rejects a mismatched NIN and a bad BVN with the demo triggers', async () => {
        const { token } = await user('client')

        const bad = await apiRequest(app).post('/api/me/kyc/tier-1').auth(token)
            .send({ ...TIER1, nin: '00001234567' }) // demo identity-mismatch trigger
        expect(bad.body.data).toMatchObject({ tier: 0, status: 'unverified' })
        expect(bad.body.data.rejectionReason).toContain('NIMC')

        // Verify Tier 1 properly, then a rejected BVN keeps Tier 1.
        await apiRequest(app).post('/api/me/kyc/tier-1').auth(token).send(TIER1)
        const badBvn = await apiRequest(app).post('/api/me/kyc/tier-2').auth(token).send({ bvn: '20000123456' })
        expect(badBvn.body.data).toMatchObject({ tier: 1, status: 'verified' })
        expect(badBvn.body.data.rejectionReason).toContain('BVN')
    })

    it('enforces validation and gating', async () => {
        const client = await user('client')
        const creator = await user('creator')

        // Invalid NIN length.
        const badNin = await apiRequest(app).post('/api/me/kyc/tier-1').auth(client.token).send({ ...TIER1, nin: '123' })
        expect(badNin.status).toBe(422)

        // Tier 2 before Tier 1.
        const early = await apiRequest(app).post('/api/me/kyc/tier-2').auth(client.token).send({ bvn: '22345678901' })
        expect(early.status).toBe(422)

        // Creator Tier 2 needs a business address.
        await apiRequest(app).post('/api/me/kyc/tier-1').auth(creator.token).send(TIER1)
        const noBiz = await apiRequest(app).post('/api/me/kyc/tier-2').auth(creator.token).send({ bvn: '22345678901' })
        expect(noBiz.status).toBe(422)
    })
})

import { afterAll, afterEach, describe, expect, it } from 'vitest'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { KycProfile } from 'src/app/models/KycProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const profileIds: string[] = []

const TIER1 = {
    legalName: 'Ada Obi', dateOfBirth: '1995-05-05', nin: '12345678901',
    phone: '08012345678', selfieUrl: 'https://cdn.test/selfie.jpg',
}

async function makeUser (role: 'client' | 'admin') {
    const user = await new User().fill({
        firstName: 'Ky', lastName: role, email: `kyc-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    let profileId: string | null = null
    if (role === 'client') {
        const p = await new ClientProfile().fill({ userId: user.id }).save()
        profileId = p.id
        profileIds.push(p.id)
    }

    return { user, profileId, token: (await auth.create(user)).token }
}

describe('Admin KYC review queue HTTP', () => {
    afterEach(async () => {
        for (const pid of profileIds) await KycProfile.query().where({ ownerType: 'ClientProfile', ownerId: pid }).delete()
        for (const id of userIds) {
            await ClientProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        profileIds.length = userIds.length = 0
    })

    afterAll(() => {
 delete process.env.KYC_AUTO_VERIFY 
})

    it('queues a submission for manual review, then an admin approves it', async () => {
        process.env.KYC_AUTO_VERIFY = 'false'
        const member = await makeUser('client')
        const admin = await makeUser('admin')

        // with auto-verify off, the submission is pending (not auto-verified)
        const submit = await apiRequest(app).post('/api/me/kyc/tier-1').auth(member.token).send(TIER1)
        expect(submit.body.data).toMatchObject({ tier: 0, status: 'pending' })

        // it shows in the admin queue
        const queue = await apiRequest(app).get('/api/admin/kyc?status=pending').auth(admin.token)
        expect(queue.status, queue.text).toBe(200)
        const entry = queue.body.data.find((k: { ownerId: string }) => k.ownerId === member.profileId)
        expect(entry).toBeDefined()

        // admin approves → tier 1 verified
        const approve = await apiRequest(app).post(`/api/admin/kyc/${entry.id}/approve`).auth(admin.token).send({})
        expect([200, 201]).toContain(approve.status)
        expect(approve.body.data).toMatchObject({ tier: 1, status: 'verified' })

        // the user sees the verified state
        const me = await apiRequest(app).get('/api/me/kyc').auth(member.token)
        expect(me.body.data).toMatchObject({ tier: 1, status: 'verified' })

        delete process.env.KYC_AUTO_VERIFY
    })

    it('rejects a submission with a reason', async () => {
        process.env.KYC_AUTO_VERIFY = 'false'
        const member = await makeUser('client')
        const admin = await makeUser('admin')
        await apiRequest(app).post('/api/me/kyc/tier-1').auth(member.token).send(TIER1)

        const queue = await apiRequest(app).get('/api/admin/kyc').auth(admin.token)
        const entry = queue.body.data.find((k: { ownerId: string }) => k.ownerId === member.profileId)

        const noReason = await apiRequest(app).post(`/api/admin/kyc/${entry.id}/reject`).auth(admin.token).send({})
        expect(noReason.status).toBe(422)

        const reject = await apiRequest(app).post(`/api/admin/kyc/${entry.id}/reject`).auth(admin.token)
            .send({ reason: 'Selfie does not match ID' })
        expect([200, 201]).toContain(reject.status)
        expect(reject.body.data).toMatchObject({ status: 'rejected', rejectionReason: 'Selfie does not match ID' })

        delete process.env.KYC_AUTO_VERIFY
    })

    it('gates the review queue on kyc.review', async () => {
        const member = await makeUser('client')
        expect((await apiRequest(app).get('/api/admin/kyc').auth(member.token)).status).toBe(403)
    })
})

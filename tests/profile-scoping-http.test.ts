import { afterEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { Job } from 'src/app/models/Job'
import { KycProfile } from 'src/app/models/KycProfile'
import { KycVerification } from 'src/app/models/KycVerification'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'

const H = 'X-Itta-Profile'
const userIds: string[] = []
const jobIds: string[] = []

async function makeUser (role: 'client' | 'tailor' | 'seller') {
    const model = await new User().fill({
        firstName: 'Scope', lastName: role, email: `scope-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

async function makeJob (values: Record<string, unknown>) {
    const job = await new Job().fill({ title: 'A garment', status: 'active', ...values }).save()
    jobIds.push(job.id)

    return job
}

describe('Per-profile scoping (BACKEND_TODO §8.v / §8.w / orders dual-role)', () => {
    afterEach(async () => {
        for (const id of jobIds) await Job.query().where({ id }).delete()
        jobIds.length = 0
        for (const id of userIds) {
            await UserNotification.query().where({ userId: id }).delete()
            await KycVerification.query().where({ userId: id }).delete()
            for (const model of [ClientProfile, TailorProfile]) {
                for (const p of (await model.query().where({ userId: id }).get()).all()) {
                    await KycProfile.query().where({ ownerType: model.name, ownerId: p.id }).delete()
                }
            }
            await ClientProfile.query().where({ userId: id }).delete()
            await TailorProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('GET /orders returns the active profile side for a person who holds both profiles', async () => {
        // U owns BOTH a client and a tailor profile — the dual-role case that used
        // to AND the two scopes together and return nothing.
        const u = await makeUser('client')
        const clientProfile = await new ClientProfile().fill({ userId: u.model.id }).save()
        const tailorProfile = await new TailorProfile().fill({ userId: u.model.id }).save()

        const otherTailor = await makeUser('tailor')
        const otherTailorProfile = await new TailorProfile().fill({ userId: otherTailor.model.id }).save()
        const otherClient = await makeUser('client')
        const otherClientProfile = await new ClientProfile().fill({ userId: otherClient.model.id }).save()

        // O1: U is the CLIENT (provider is someone else). O2: U is the TAILOR.
        const o1 = await makeJob({ clientId: clientProfile.id, providerId: otherTailorProfile.id })
        const o2 = await makeJob({ clientId: otherClientProfile.id, providerId: tailorProfile.id })

        const asClient = await apiRequest(app).get('/api/orders').auth(u.token)
        expect(asClient.status, asClient.text).toBe(200)
        const clientIds = (asClient.body.data as { id: string }[]).map(o => o.id)
        expect(clientIds).toContain(o1.id)
        expect(clientIds).not.toContain(o2.id)

        const asTailor = await apiRequest(app).get('/api/orders').auth(u.token).set(H, tailorProfile.id)
        expect(asTailor.status, asTailor.text).toBe(200)
        const tailorIds = (asTailor.body.data as { id: string }[]).map(o => o.id)
        expect(tailorIds).toContain(o2.id)
        expect(tailorIds).not.toContain(o1.id)
    })

    it('notifications scope to the active profile; account-level ones surface on both', async () => {
        const u = await makeUser('client')
        await new ClientProfile().fill({ userId: u.model.id }).save()
        const tailorProfile = await new TailorProfile().fill({ userId: u.model.id }).save()

        const base = { userId: u.model.id, title: 'x', description: 'y' }
        await new UserNotification().fill({ ...base, type: 'A', recipientRole: 'client' }).save()
        await new UserNotification().fill({ ...base, type: 'B', recipientRole: 'tailor' }).save()
        await new UserNotification().fill({ ...base, type: 'C', recipientRole: null }).save() // account-level

        const asClient = await apiRequest(app).get('/api/notifications').auth(u.token)
        const clientTypes = (asClient.body.data as { type: string, recipientRole: string }[])
        expect(clientTypes.map(n => n.type).sort()).toEqual(['A', 'C'])
        // The account-level row is stamped with the serving role so the FE role filter keeps it.
        expect(clientTypes.every(n => n.recipientRole === 'client')).toBe(true)

        const asTailor = await apiRequest(app).get('/api/notifications').auth(u.token).set(H, tailorProfile.id)
        expect((asTailor.body.data as { type: string }[]).map(n => n.type).sort()).toEqual(['B', 'C'])

        // Unread counts are per profile (client sees A+C = 2, tailor sees B+C = 2).
        const clientCount = await apiRequest(app).get('/api/notifications/unread-count').auth(u.token)
        expect(clientCount.body.data.unread).toBe(2)

        // read-all as the tailor must not touch the client-only row (A).
        await apiRequest(app).post('/api/notifications/read-all').auth(u.token).set(H, tailorProfile.id)
        const clientAfter = await apiRequest(app).get('/api/notifications/unread-count').auth(u.token)
        expect(clientAfter.body.data.unread).toBe(1) // only A remains unread (C was shared + read)
    })

    it('KYC identity carries over when a verified person links a second profile', async () => {
        // U verifies Tier-1 as a client, then links a tailor profile.
        const u = await makeUser('client')
        await new ClientProfile().fill({ userId: u.model.id }).save()

        const open = await apiRequest(app).post('/api/me/kyc/sessions').auth(u.token).send({ step: 'identity' })
        expect([200, 201], open.text).toContain(open.status)
        await apiRequest(app).put(`/api/me/kyc/sessions/${open.body.data.sessionId}`).auth(u.token).send({})
        const verify = await apiRequest(app).get('/api/me/kyc').auth(u.token)
        expect(verify.body.data.tier).toBe(1)

        const link = await apiRequest(app).post('/api/me/profiles').auth(u.token).send({ role: 'tailor' })
        expect(link.status, link.text).toBe(201)
        const tailorProfile = await TailorProfile.query().where({ userId: u.model.id }).firstOrFail()

        // Acting as the freshly-linked tailor, the person is already verified (no re-KYC).
        const asTailor = await apiRequest(app).get('/api/me/kyc').auth(u.token).set(H, tailorProfile.id)
        expect(asTailor.status, asTailor.text).toBe(200)
        expect(asTailor.body.data.tier).toBe(1)
        expect(asTailor.body.data.status).toBe('verified')
    })
})

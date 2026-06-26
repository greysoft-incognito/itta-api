import { afterEach, describe, expect, it } from 'vitest'

import { Block } from 'src/app/models/Block'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Hash } from '@arkstack/common'
import { Report } from 'src/app/models/Report'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser (role: 'client' | 'tailor' | 'admin') {
    const user = await new User().fill({
        firstName: role === 'tailor' ? 'Maker' : role === 'admin' ? 'Mod' : 'Buyer', lastName: 'RB',
        email: `rb-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    let profileId: string | null = null
    if (role === 'tailor') profileId = (await new TailorProfile().fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 }).save()).id
    if (role === 'client') profileId = (await new ClientProfile().fill({ userId: user.id }).save()).id

    return { user, profileId, token: (await auth.create(user)).token }
}

describe('Reports + blocks HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await Report.query().where({ reporterId: id }).delete()
            await Block.query().where({ blockerId: id }).delete()
            await Block.query().where({ blockedId: id }).delete()
            await TailorProfile.query().where({ userId: id }).delete()
            await ClientProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('files a report, dedupes re-files, scopes reads, and admins triage it', async () => {
        const reporter = await makeUser('client')
        const tailor = await makeUser('tailor')
        const admin = await makeUser('admin')

        // file a report against a tailor
        const filed = await apiRequest(app).post('/api/reports').auth(reporter.token).send({
            targetType: 'tailor', targetId: tailor.profileId, reason: 'scam', details: 'Asked for payment off-platform.',
        })
        expect(filed.status, filed.text).toBe(201)
        expect(filed.body.data).toMatchObject({ targetType: 'tailor', reason: 'scam', status: 'pending' })
        const reportId = filed.body.data.id

        // re-filing the same open target is idempotent (returns 200, not a duplicate)
        const again = await apiRequest(app).post('/api/reports').auth(reporter.token).send({
            targetType: 'tailor', targetId: tailor.profileId, reason: 'spam',
        })
        expect(again.status).toBe(200)
        expect(again.body.data.id).toBe(reportId)

        // bad target type / reason are rejected
        const badType = await apiRequest(app).post('/api/reports').auth(reporter.token).send({ targetType: 'planet', targetId: 'x', reason: 'spam' })
        expect(badType.status).toBe(422)
        const badReason = await apiRequest(app).post('/api/reports').auth(reporter.token).send({ targetType: 'review', targetId: 'x', reason: 'nope' })
        expect(badReason.status).toBe(422)

        // reporter sees only their own reports
        const mine = await apiRequest(app).get('/api/me/reports').auth(reporter.token)
        expect(mine.body.data).toHaveLength(1)
        const tailorReports = await apiRequest(app).get('/api/me/reports').auth(tailor.token)
        expect(tailorReports.body.data).toHaveLength(0)

        // admin queue is gated, then the admin actions the report
        const blocked = await apiRequest(app).get('/api/admin/reports').auth(reporter.token)
        expect(blocked.status).toBe(403)
        const queue = await apiRequest(app).get('/api/admin/reports').auth(admin.token)
        expect(queue.body.data.some((r: { id: string }) => r.id === reportId)).toBe(true)
        const actioned = await apiRequest(app).patch(`/api/admin/reports/${reportId}`).auth(admin.token)
            .send({ status: 'actioned', resolution: 'Warned the account.' })
        expect(actioned.status, actioned.text).toBe(200)
        expect(actioned.body.data).toMatchObject({ status: 'actioned', resolution: 'Warned the account.' })
    })

    it('blocks a tailor, lists the block, and stops direct requests until unblocked', async () => {
        const client = await makeUser('client')
        const tailor = await makeUser('tailor')

        // block the tailor (route takes the tailor-profile id)
        const blocked = await apiRequest(app).post(`/api/tailors/${tailor.profileId}/block`).auth(client.token)
        expect([200, 201]).toContain(blocked.status)
        expect(blocked.body.data.blocked).toBe(true)

        // it appears in the blocked list with display info
        const list = await apiRequest(app).get('/api/me/blocks').auth(client.token)
        expect(list.body.data).toHaveLength(1)
        expect(list.body.data[0]).toMatchObject({ userId: tailor.user.id, providerId: tailor.profileId })

        // a direct request to the blocked tailor is refused
        const refused = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            providerId: tailor.profileId,
            designReference: { kind: 'description', description: 'Gown' },
            fabricHandling: 'own-fabric',
            budget: { kind: 'open' },
        })
        expect(refused.status).toBe(422)

        // unblock → the list empties and requests flow again
        const unblocked = await apiRequest(app).delete(`/api/tailors/${tailor.profileId}/block`).auth(client.token)
        expect(unblocked.body.data.blocked).toBe(false)
        const empty = await apiRequest(app).get('/api/me/blocks').auth(client.token)
        expect(empty.body.data).toHaveLength(0)

        const ok = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            providerId: tailor.profileId,
            designReference: { kind: 'description', description: 'Gown' },
            fabricHandling: 'own-fabric',
            budget: { kind: 'open' },
        })
        expect(ok.status, ok.text).toBe(201)
    })

    it('rejects self-block and is idempotent', async () => {
        const tailor = await makeUser('tailor')
        // self-block (own tailor profile) is rejected
        const selfBlock = await apiRequest(app).post(`/api/tailors/${tailor.profileId}/block`).auth(tailor.token)
        expect(selfBlock.status, selfBlock.text).toBe(422)

        const client = await makeUser('client')
        await apiRequest(app).post(`/api/tailors/${tailor.profileId}/block`).auth(client.token)
        // blocking twice doesn't create a duplicate
        await apiRequest(app).post(`/api/tailors/${tailor.profileId}/block`).auth(client.token)
        const count = Number(await Block.query().where({ blockerId: client.user.id, blockedId: tailor.user.id }).count())
        expect(count).toBe(1)
    })
})

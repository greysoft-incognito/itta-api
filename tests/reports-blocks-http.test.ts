import { afterEach, describe, expect, it } from 'vitest'

import { Block } from 'src/app/models/Block'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Hash } from '@arkstack/common'
import { Report } from 'src/app/models/Report'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function makeUser (role: 'client' | 'creator' | 'admin') {
    const user = await new User().fill({
        firstName: role === 'creator' ? 'Maker' : role === 'admin' ? 'Mod' : 'Buyer', lastName: 'RB',
        email: `rb-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(user.id)

    let profileId: string | null = null
    if (role === 'creator') profileId = (await new CreatorProfile().fill({ userId: user.id, specialisms: [], rating: 0, reviewCount: 0 }).save()).id
    if (role === 'client') profileId = (await new ClientProfile().fill({ userId: user.id }).save()).id

    return { user, profileId, token: (await auth.create(user)).token }
}

describe('Reports + blocks HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await Report.query().where({ reporterId: id }).delete()
            await Block.query().where({ blockerId: id }).delete()
            await Block.query().where({ blockedId: id }).delete()
            await CreatorProfile.query().where({ userId: id }).delete()
            await ClientProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('files a report, dedupes re-files, scopes reads, and admins triage it', async () => {
        const reporter = await makeUser('client')
        const creator = await makeUser('creator')
        const admin = await makeUser('admin')

        // file a report against a creator
        const filed = await apiRequest(app).post('/api/reports').auth(reporter.token).send({
            targetType: 'creator', targetId: creator.profileId, reason: 'scam', details: 'Asked for payment off-platform.',
        })
        expect(filed.status, filed.text).toBe(201)
        expect(filed.body.data).toMatchObject({ targetType: 'creator', reason: 'scam', status: 'pending' })
        const reportId = filed.body.data.id

        // re-filing the same open target is idempotent (returns 200, not a duplicate)
        const again = await apiRequest(app).post('/api/reports').auth(reporter.token).send({
            targetType: 'creator', targetId: creator.profileId, reason: 'spam',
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
        const creatorReports = await apiRequest(app).get('/api/me/reports').auth(creator.token)
        expect(creatorReports.body.data).toHaveLength(0)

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

    it('blocks a creator, lists the block, and stops direct requests until unblocked', async () => {
        const client = await makeUser('client')
        const creator = await makeUser('creator')

        // block the creator (route takes the creator-profile id)
        const blocked = await apiRequest(app).post(`/api/creators/${creator.profileId}/block`).auth(client.token)
        expect([200, 201]).toContain(blocked.status)
        expect(blocked.body.data.blocked).toBe(true)

        // it appears in the blocked list with display info
        const list = await apiRequest(app).get('/api/me/blocks').auth(client.token)
        expect(list.body.data).toHaveLength(1)
        expect(list.body.data[0]).toMatchObject({ userId: creator.user.id, creatorId: creator.profileId })

        // a direct request to the blocked creator is refused
        const refused = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            creatorId: creator.profileId,
            designReference: { kind: 'description', description: 'Gown' },
            fabricHandling: 'own-fabric',
            budget: { kind: 'open' },
        })
        expect(refused.status).toBe(422)

        // unblock → the list empties and requests flow again
        const unblocked = await apiRequest(app).delete(`/api/creators/${creator.profileId}/block`).auth(client.token)
        expect(unblocked.body.data.blocked).toBe(false)
        const empty = await apiRequest(app).get('/api/me/blocks').auth(client.token)
        expect(empty.body.data).toHaveLength(0)

        const ok = await apiRequest(app).post('/api/sew-requests').auth(client.token).send({
            creatorId: creator.profileId,
            designReference: { kind: 'description', description: 'Gown' },
            fabricHandling: 'own-fabric',
            budget: { kind: 'open' },
        })
        expect(ok.status, ok.text).toBe(201)
    })

    it('rejects self-block and is idempotent', async () => {
        const creator = await makeUser('creator')
        // self-block (own creator profile) is rejected
        const selfBlock = await apiRequest(app).post(`/api/creators/${creator.profileId}/block`).auth(creator.token)
        expect(selfBlock.status, selfBlock.text).toBe(422)

        const client = await makeUser('client')
        await apiRequest(app).post(`/api/creators/${creator.profileId}/block`).auth(client.token)
        // blocking twice doesn't create a duplicate
        await apiRequest(app).post(`/api/creators/${creator.profileId}/block`).auth(client.token)
        const count = Number(await Block.query().where({ blockerId: client.user.id, blockedId: creator.user.id }).count())
        expect(count).toBe(1)
    })
})

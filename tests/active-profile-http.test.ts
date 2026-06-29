import { afterEach, describe, expect, it } from 'vitest'
import { randomUUID } from 'node:crypto'

import { Hash } from '@arkstack/common'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'

const userIds: string[] = []

async function makeUser (role: 'client' | 'tailor') {
    const model = await new User().fill({
        firstName: 'Ap', lastName: role, email: `ap-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

const H = 'X-Itta-Profile'

describe('Active-profile header (Phase 15A)', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await TailorProfile.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('lets a client-default user act as their tailor profile via the header', async () => {
        // Persisted role is client, but the user also owns a tailor profile (multi-account).
        const u = await makeUser('client')
        const tailor = await new TailorProfile().fill({ userId: u.model.id }).save()

        // No header → the tailor-gated route sees the persisted role (client) → 403.
        const noHeader = await apiRequest(app).get('/api/me/tailor/balance').auth(u.token)
        expect(noHeader.status).toBe(403)

        // Header naming the owned tailor profile → resolves as tailor → 200.
        const withHeader = await apiRequest(app).get('/api/me/tailor/balance').auth(u.token).set(H, tailor.id)
        expect(withHeader.status, withHeader.text).toBe(200)
        expect(withHeader.body.data).toMatchObject({ available: 0, currency: 'NGN' })

        // The header did NOT persist anything: a fresh no-header request is 403 again
        // (proves it's per-request, so different devices stay independent).
        const again = await apiRequest(app).get('/api/me/tailor/balance').auth(u.token)
        expect(again.status).toBe(403)
    })

    it('ignores a header naming a profile the user does not own (falls back to default)', async () => {
        const u = await makeUser('client')
        // A tailor profile owned by someone ELSE.
        const other = await makeUser('tailor')
        const foreign = await new TailorProfile().fill({ userId: other.model.id }).save()

        const res = await apiRequest(app).get('/api/me/tailor/balance').auth(u.token).set(H, foreign.id)
        // Not honoured → still client → 403 (no privilege escalation across accounts).
        expect(res.status).toBe(403)
    })

    it('two requests with different headers resolve independently (per-device)', async () => {
        const u = await makeUser('client')
        const tailor = await new TailorProfile().fill({ userId: u.model.id }).save()

        // "Device A" acts as tailor; "device B" (same token, no header) stays client.
        const deviceA = await apiRequest(app).get('/api/me/tailor/balance').auth(u.token).set(H, tailor.id)
        const deviceB = await apiRequest(app).get('/api/me/tailor/balance').auth(u.token)

        expect(deviceA.status).toBe(200)
        expect(deviceB.status).toBe(403)
    })
})

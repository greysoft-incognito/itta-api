import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { TwoFactor } from '@arkstack/auth'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function user () {
    const model = await new User().fill({
        firstName: 'Tfa', lastName: 'User', email: `tfa-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(model.id)

    return { token: (await auth.create(model)).token, model }
}

describe('Two-factor enrollment HTTP', () => {
    beforeAll(() => {
        process.env.TWO_FACTOR_ENCRYPTION_KEY ||= 'test-two-factor-encryption-key'
    })

    afterEach(async () => {
        for (const id of userIds) {
            await TwoFactor.clear(id).catch(() => undefined)
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('enrolls with a confirmed code, reports status, and disables', async () => {
        const { token, model } = await user()

        expect((await apiRequest(app).get('/api/me/2fa').auth(token)).body.data.enabled).toBe(false)

        const setup = await apiRequest(app).post('/api/me/2fa/setup').auth(token).send({})
        const secret = setup.body.data.secret
        expect(secret).toBeTruthy()
        expect(setup.body.data.otpauthUrl).toContain('otpauth://')

        const code = TwoFactor.getTotp(model, secret).generate()
        const enabled = await apiRequest(app).post('/api/me/2fa/enable').auth(token).send({ code })
        expect([200, 201]).toContain(enabled.status)
        expect(enabled.body.data.enabled).toBe(true)

        const status = await apiRequest(app).get('/api/me/2fa').auth(token)
        expect(status.body.data).toMatchObject({ enabled: true, method: 'authenticator' })

        const off = await apiRequest(app).delete('/api/me/2fa').auth(token).send({ password: 'password123' })
        expect(off.body.data.enabled).toBe(false)
        expect((await apiRequest(app).get('/api/me/2fa').auth(token)).body.data.enabled).toBe(false)
    })

    it('rejects a wrong confirmation code and disabling when not enabled', async () => {
        const { token } = await user()

        await apiRequest(app).post('/api/me/2fa/setup').auth(token).send({})
        const bad = await apiRequest(app).post('/api/me/2fa/enable').auth(token).send({ code: '000000' })
        expect(bad.status).toBe(422)

        const off = await apiRequest(app).delete('/api/me/2fa').auth(token).send({ password: 'password123' })
        expect(off.status).toBe(422) // not enabled
    })
})

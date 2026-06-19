import { afterEach, describe, expect, it } from 'vitest'

import { AccountRequest } from 'src/app/models/AccountRequest'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function user () {
    const model = await new User().fill({
        firstName: 'Acct', lastName: 'User', email: `acct-${randomUUID()}@example.com`,
        phone: `+234801${Math.floor(1000000 + Math.random() * 8999999)}`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(model.id)

    return model
}

describe('Account security + lifecycle HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await AccountRequest.query().where({ userId: id }).delete()
            await UserNotification.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('changes the password only with the correct current one', async () => {
        const u = await user()
        const token = (await auth.create(u)).token

        const wrong = await apiRequest(app).put('/api/me/password').auth(token)
            .send({ currentPassword: 'nope', password: 'newpassword456' })
        expect(wrong.status).toBe(422)

        const ok = await apiRequest(app).put('/api/me/password').auth(token)
            .send({ currentPassword: 'password123', password: 'newpassword456' })
        expect(ok.status).toBe(202)

        const fresh = await User.query().findOrFail(u.id)
        expect(await Hash.verify('newpassword456', fresh.password)).toBe(true)

        // A security alert is emitted to the account owner.
        const alerts = (await UserNotification.query().where({ userId: u.id, type: 'SECURITY_ALERT' }).get()).all()
        expect(alerts).toHaveLength(1)
        expect(alerts[0].getAttribute('title')).toBe('Password changed')
    })

    it('changes email and marks it unverified', async () => {
        const u = await user()
        const token = (await auth.create(u)).token
        const newEmail = `new-${randomUUID()}@example.com`

        const res = await apiRequest(app).put('/api/me/email').auth(token)
            .send({ email: newEmail, currentPassword: 'password123' })
        expect(res.status).toBe(202)

        const fresh = await User.query().findOrFail(u.id)
        expect(fresh.email).toBe(newEmail)
        expect(fresh.emailVerifiedAt).toBeFalsy()
    })

    it('requests a data export idempotently', async () => {
        const token = (await auth.create(await user())).token

        const first = await apiRequest(app).post('/api/me/data-export').auth(token).send({})
        expect(first.status).toBe(202)
        expect(first.body.data.status).toBe('pending')

        const second = await apiRequest(app).post('/api/me/data-export').auth(token).send({})
        expect(second.body.data.id).toBe(first.body.data.id) // same open request

        const status = await apiRequest(app).get('/api/me/data-export').auth(token)
        expect(status.body.data.type).toBe('data-export')
    })

    it('schedules and revokes an account deletion', async () => {
        const token = (await auth.create(await user())).token

        const denied = await apiRequest(app).post('/api/me/deletion').auth(token).send({ currentPassword: 'wrong' })
        expect(denied.status).toBe(422)

        const scheduled = await apiRequest(app).post('/api/me/deletion').auth(token).send({ currentPassword: 'password123' })
        expect(scheduled.status).toBe(202)
        expect(scheduled.body.data.status).toBe('pending')
        expect(scheduled.body.data.scheduledFor).toBeTruthy()

        const cancelled = await apiRequest(app).delete('/api/me/deletion').auth(token)
        expect(cancelled.status).toBe(202)
        expect(cancelled.body.data.status).toBe('cancelled')

        const status = await apiRequest(app).get('/api/me/deletion').auth(token)
        expect(status.body.data.status).toBe('cancelled')
    })
})

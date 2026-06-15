import { afterEach, describe, expect, it } from 'vitest'

import { Address } from 'src/app/models/Address'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []

async function client () {
    const user = await new User().fill({
        firstName: 'Addr', lastName: 'User', email: `addr-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(user.id)

    return (await auth.create(user)).token
}

const sample = { recipientName: 'Amaka O', phone: '08030000000', line1: '12 Marina', city: 'Lagos', state: 'Lagos' }

describe('Addresses HTTP', () => {
    afterEach(async () => {
        for (const id of userIds) {
            await Address.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('manages addresses with a single default', async () => {
        const token = await client()

        // first address is the default
        const first = await apiRequest(app).post('/api/me/addresses').auth(token).send({ ...sample, label: 'Home' })
        expect(first.status, first.text).toBe(201)
        expect(first.body.data.isDefault).toBe(true)
        expect(first.body.data.country).toBe('NG')
        const firstId = first.body.data.id

        // second is not default
        const second = await apiRequest(app).post('/api/me/addresses').auth(token).send({ ...sample, label: 'Office' })
        expect(second.body.data.isDefault).toBe(false)
        const secondId = second.body.data.id

        // promote the second
        const promote = await apiRequest(app).patch(`/api/me/addresses/${secondId}/default`).auth(token)
        expect(promote.status, promote.text).toBe(200)
        const list = await apiRequest(app).get('/api/me/addresses').auth(token)
        const byId = Object.fromEntries(list.body.data.map((a: { id: string, isDefault: boolean }) => [a.id, a.isDefault]))
        expect(byId[secondId]).toBe(true)
        expect(byId[firstId]).toBe(false)
        expect(list.body.data[0].id).toBe(secondId) // default first

        // update fields
        const updated = await apiRequest(app).patch(`/api/me/addresses/${firstId}`).auth(token).send({ city: 'Ibadan' })
        expect(updated.body.data.city).toBe('Ibadan')

        // delete the default → the other is promoted
        const removed = await apiRequest(app).delete(`/api/me/addresses/${secondId}`).auth(token)
        expect(removed.status).toBe(204)
        const after = await apiRequest(app).get('/api/me/addresses').auth(token)
        expect(after.body.data).toHaveLength(1)
        expect(after.body.data[0].isDefault).toBe(true)
    })

    it('forbids touching another user\'s address', async () => {
        const owner = await client()
        const intruder = await client()
        const created = await apiRequest(app).post('/api/me/addresses').auth(owner).send(sample)

        const forbidden = await apiRequest(app).patch(`/api/me/addresses/${created.body.data.id}`).auth(intruder).send({ city: 'X' })
        expect(forbidden.status).toBe(403)
    })
})

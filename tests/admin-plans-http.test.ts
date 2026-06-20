import { afterEach, describe, expect, it } from 'vitest'

import { Hash } from '@arkstack/common'
import { Plan } from 'src/app/models/Plan'
import { PlanFeature } from 'src/app/models/PlanFeature'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

const userIds: string[] = []
const planIds: string[] = []

async function admin () {
    const model = await new User().fill({
        firstName: 'Plan', lastName: 'admin', email: `plan-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'admin',
    }).save()
    userIds.push(model.id)

    return (await auth.create(model)).token
}

describe('Admin plan management HTTP', () => {
    afterEach(async () => {
        for (const id of planIds) {
            await PlanFeature.query().where({ planId: id }).delete()
            await Plan.query().where({ id }).delete()
        }
        for (const id of userIds) await User.query().where({ id }).delete()
        planIds.length = userIds.length = 0
    })

    it('serves the feature-key catalog (not captured by the :plan route)', async () => {
        const token = await admin()
        const res = await apiRequest(app).get('/api/admin/plans/feature-catalog').auth(token)

        expect(res.status, res.text).toBe(200)
        expect(Array.isArray(res.body.data)).toBe(true)
        const keys = (res.body.data as { key: string }[]).map(e => e.key)
        expect(keys).toContain('premium_catalogs')
        expect(res.body.data[0]).toHaveProperty('label')
    })

    it('creates a plan with a feature and reads it back', async () => {
        const token = await admin()
        const code = `test_${randomUUID().slice(0, 8)}`

        const created = await apiRequest(app).post('/api/admin/plans').auth(token).send({
            code, name: 'Test Plan', audience: 'client', entitlementPlan: 'itta_plus',
            amount: 1500, interval: 'monthly',
            features: [{ key: 'premium_catalogs', label: 'Premium catalogs', included: true }],
        })
        expect(created.status, created.text).toBe(201)
        planIds.push(created.body.data.id)
        expect(created.body.data.features).toHaveLength(1)
        expect(created.body.data.features[0].key).toBe('premium_catalogs')

        const show = await apiRequest(app).get(`/api/admin/plans/${created.body.data.id}`).auth(token)
        expect(show.status).toBe(200)
        expect(show.body.data.code).toBe(code)
    })

    it('rejects a duplicate plan code', async () => {
        const token = await admin()
        const code = `dup_${randomUUID().slice(0, 8)}`
        const body = { code, name: 'Dup', audience: 'client', entitlementPlan: 'itta_plus', amount: 1000, interval: 'monthly' }

        const first = await apiRequest(app).post('/api/admin/plans').auth(token).send(body)
        planIds.push(first.body.data.id)
        const second = await apiRequest(app).post('/api/admin/plans').auth(token).send(body)
        expect(second.status).toBe(422)
    })
})

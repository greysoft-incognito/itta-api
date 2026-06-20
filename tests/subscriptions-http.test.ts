import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { clearPaystack, stubPaystack } from './setup/paystack'

import { Entitlement } from 'src/app/models/Entitlement'
import { Hash } from '@arkstack/common'
import { Plan } from 'src/app/models/Plan'
import { Subscription } from 'src/app/models/Subscription'
import { SubscriptionPayment } from 'src/app/models/SubscriptionPayment'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { app } from 'src/core/bootstrap'
import { auth } from 'src/core/auth-instance'
import { createHmac, randomUUID } from 'node:crypto'
import { syncPlanCatalog } from 'src/app/support/features'

const SECRET = 'sk_test_itta_subs'
const userIds: string[] = []

async function makeUser (role: 'client' | 'creator') {
    const model = await new User().fill({
        firstName: 'Sub', lastName: role, email: `sub-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role,
    }).save()
    userIds.push(model.id)

    return { model, token: (await auth.create(model)).token }
}

function signedChargeWebhook (reference: string) {
    const raw = JSON.stringify({
        event: 'charge.success',
        data: {
            reference,
            status: 'success',
            authorization: { authorization_code: 'AUTH_test123', reusable: true },
            customer: { email: 'sub@example.com' },
        },
    })
    const signature = createHmac('sha512', SECRET).update(raw).digest('hex')

    return { raw, signature }
}

describe('Premium subscriptions HTTP', () => {
    beforeAll(async () => {
        process.env.PAYSTACK_SECRET_KEY = SECRET
        await syncPlanCatalog()
    })

    afterEach(async () => {
        vi.restoreAllMocks()
        clearPaystack()
        for (const id of userIds) {
            await SubscriptionPayment.query().where({ userId: id }).delete()
            await Subscription.query().where({ userId: id }).delete()
            await Entitlement.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('lists active plans with their feature flags', async () => {
        const { token } = await makeUser('client')
        const res = await apiRequest(app).get('/api/plans').auth(token)

        expect(res.status).toBe(200)
        const plus = (res.body.data as any[]).find(p => p.code === 'itta_plus')
        expect(plus).toBeTruthy()
        expect(plus.amount).toBe(2500)
        expect(plus.features.map((f: any) => f.key)).toContain('premium_catalogs')
    })

    it('subscribes, activates on a signed webhook, and grants a billing entitlement', async () => {
        const stub = stubPaystack()
        const { model, token } = await makeUser('client')
        const plan = await Plan.query().where({ code: 'itta_plus' }).firstOrFail()

        // 1. Start the subscription → Paystack init + pending records.
        const start = await apiRequest(app).post('/api/subscriptions').auth(token).send({ planId: plan.id })
        expect(start.status, start.text).toBe(201)
        const reference: string = start.body.data.reference
        expect(start.body.data.authorizationUrl).toBe('https://paystack.test/pay/abc')
        // Paystack charged the plan amount in kobo, as a string.
        expect(stub.transaction.initialize.mock.calls[0][0].amount).toBe('250000')

        const pending = await Subscription.query().where({ userId: model.id }).firstOrFail()
        expect(pending.status).toBe('pending')

        // 2. Paystack confirms via signed webhook → subscription active + entitlement.
        const { raw, signature } = signedChargeWebhook(reference)
        const hook = await apiRequest(app).post('/api/webhooks/paystack')
            .set('content-type', 'application/json').set('x-paystack-signature', signature).send(raw)
        expect(hook.status).toBe(200)

        const active = await Subscription.query().where({ userId: model.id }).firstOrFail()
        expect(active.status).toBe('active')
        expect(active.authorizationCode).toBe('AUTH_test123') // stored for hybrid renewal
        expect(active.currentPeriodEnd).toBeTruthy()

        const entitlement = (await Entitlement.query().where({ userId: model.id, plan: 'itta_plus' }).get()).all()[0]
        expect(entitlement).toBeTruthy()
        expect(entitlement.getAttribute('source')).toBe('billing')
        expect(Boolean(entitlement.getAttribute('active'))).toBe(true)

        // 3. Webhook replay is idempotent — payment already success, no second grant.
        const replay = await apiRequest(app).post('/api/webhooks/paystack')
            .set('content-type', 'application/json').set('x-paystack-signature', signature).send(raw)
        expect(replay.status).toBe(200)
        const entitlements = (await Entitlement.query().where({ userId: model.id, plan: 'itta_plus' }).get()).all()
        expect(entitlements.length).toBe(1)
    })

    it('rejects subscribing to a plan whose audience does not match the role', async () => {
        const { token } = await makeUser('client')
        const proPlan = await Plan.query().where({ code: 'creator_pro' }).firstOrFail()

        const res = await apiRequest(app).post('/api/subscriptions').auth(token).send({ planId: proPlan.id })
        expect(res.status).toBe(422)
    })

    it('cancels a subscription at period end', async () => {
        const stub = stubPaystack()
        const { model, token } = await makeUser('client')
        const plan = await Plan.query().where({ code: 'itta_plus' }).firstOrFail()

        const start = await apiRequest(app).post('/api/subscriptions').auth(token).send({ planId: plan.id })
        const { raw, signature } = signedChargeWebhook(start.body.data.reference)
        await apiRequest(app).post('/api/webhooks/paystack')
            .set('content-type', 'application/json').set('x-paystack-signature', signature).send(raw)

        const sub = await Subscription.query().where({ userId: model.id }).firstOrFail()
        const res = await apiRequest(app).post(`/api/subscriptions/${sub.id}/cancel`).auth(token).send({})
        expect(res.status).toBe(200)

        const cancelled = await Subscription.query().findOrFail(sub.id)
        expect(cancelled.autoRenew).toBe(false)
        expect(cancelled.cancelAtPeriodEnd).toBe(true)
        // End-of-period cancel keeps the entitlement live until expiry.
        expect(cancelled.status).toBe('active')
        void stub
    })
})

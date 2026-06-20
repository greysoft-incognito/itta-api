import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { clearPaystack, stubPaystack } from './setup/paystack'

import { Entitlement } from 'src/app/models/Entitlement'
import { Hash } from '@arkstack/common'
import { Plan } from 'src/app/models/Plan'
import { Subscription } from 'src/app/models/Subscription'
import { SubscriptionPayment } from 'src/app/models/SubscriptionPayment'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import { app } from 'src/core/bootstrap'
import { grantEntitlement } from 'src/app/support/entitlements'
import { randomUUID } from 'node:crypto'
import { sweepSubscriptions } from 'src/app/support/subscription-sweep'
import { syncPlanCatalog } from 'src/app/support/features'

const userIds: string[] = []

async function member () {
    const model = await new User().fill({
        firstName: 'Sweep', lastName: 'member', email: `sweep-${randomUUID()}@example.com`,
        password: await Hash.make('password123'), role: 'client',
    }).save()
    userIds.push(model.id)

    return model
}

/** An active subscription whose period ended `daysAgo` days ago (or ends in the future if negative). */
async function activeSubscription (userId: string, plan: Plan, opts: { endsInDays: number, autoRenew?: boolean, withAuth?: boolean }) {
    const periodEnd = new Date(Date.now() + opts.endsInDays * 86_400_000)
    const entitlement = await grantEntitlement(userId, plan.entitlementPlan, { source: 'billing', expiresAt: periodEnd.toISOString() })

    return new Subscription().fill({
        userId, planId: plan.id, entitlementId: entitlement.id, status: 'active',
        amount: plan.amount, currency: plan.currency, interval: plan.interval,
        autoRenew: opts.autoRenew ?? true, cancelAtPeriodEnd: false,
        currentPeriodStart: new Date(Date.now() - 30 * 86_400_000), currentPeriodEnd: periodEnd,
        authorizationCode: opts.withAuth === false ? null : 'AUTH_renew',
        customerEmail: `sweep-${randomUUID()}@example.com`,
    }).save()
}

describe('Subscription renewal/expiry sweep', () => {
    let plan: Plan

    beforeAll(async () => {
        process.env.PAYSTACK_SECRET_KEY = 'sk_test_sweep'
        void app
        await syncPlanCatalog()
        plan = await Plan.query().where({ code: 'itta_plus' }).firstOrFail()
    })

    afterEach(async () => {
        clearPaystack()
        vi.restoreAllMocks()
        for (const id of userIds) {
            await SubscriptionPayment.query().where({ userId: id }).delete()
            await Subscription.query().where({ userId: id }).delete()
            await Entitlement.query().where({ userId: id }).delete()
            await UserNotification.query().where({ userId: id }).delete()
            await User.query().where({ id }).delete()
        }
        userIds.length = 0
    })

    it('renews a due auto-renewing subscription off-session and extends the period', async () => {
        const stub = stubPaystack()
        stub.transaction.chargeAuthorization.mockResolvedValue({
            status: true,
            data: { status: 'success', reference: 'ref', amount: 250000, currency: 'NGN', authorization: { authorization_code: 'AUTH_renew' } },
        })
        const user = await member()
        const sub = await activeSubscription(user.id, plan, { endsInDays: -1 })

        const summary = await sweepSubscriptions()
        expect(summary.renewed).toBeGreaterThanOrEqual(1)
        expect(stub.transaction.chargeAuthorization).toHaveBeenCalled()

        const renewed = await Subscription.query().findOrFail(sub.id)
        expect(renewed.status).toBe('active')
        expect(new Date(renewed.currentPeriodEnd!).getTime()).toBeGreaterThan(Date.now())

        const payments = (await SubscriptionPayment.query().where({ subscriptionId: sub.id, purpose: 'renewal' }).get()).all()
        expect(payments.some(p => p.getAttribute('status') === 'success')).toBe(true)
    })

    it('marks a subscription past_due when the renewal charge fails', async () => {
        const stub = stubPaystack()
        stub.transaction.chargeAuthorization.mockResolvedValue({ status: true, data: { status: 'failed', reference: 'ref', amount: 250000, currency: 'NGN' } })
        const user = await member()
        const sub = await activeSubscription(user.id, plan, { endsInDays: -1 })

        const summary = await sweepSubscriptions()
        expect(summary.pastDue).toBeGreaterThanOrEqual(1)

        const after = await Subscription.query().findOrFail(sub.id)
        expect(after.status).toBe('past_due')
    })

    it('expires a due subscription that is not auto-renewing', async () => {
        const user = await member()
        const sub = await activeSubscription(user.id, plan, { endsInDays: -1, autoRenew: false })

        const summary = await sweepSubscriptions()
        expect(summary.expired).toBeGreaterThanOrEqual(1)
        expect((await Subscription.query().findOrFail(sub.id)).status).toBe('expired')
    })

    it('sends a one-per-period renewal reminder for subscriptions nearing period end', async () => {
        const user = await member()
        const sub = await activeSubscription(user.id, plan, { endsInDays: 2 })

        await sweepSubscriptions()
        await sweepSubscriptions() // second run must not duplicate the reminder

        const reminders = (await UserNotification.query().where({ userId: user.id, type: 'subscription-renewal' }).get()).all()
        expect(reminders).toHaveLength(1)
        // untouched: still active, future period
        expect((await Subscription.query().findOrFail(sub.id)).status).toBe('active')
    })
})

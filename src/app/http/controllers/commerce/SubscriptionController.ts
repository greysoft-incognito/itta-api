import { cancelSubscription, startSubscription } from '@app/support/subscriptions'

import { BaseController } from '@controllers/BaseController'
import { Plan } from '@app/models/Plan'
import PlanCollection from 'src/app/http/resources/PlanCollection'
import { RequestException } from '@arkstack/common'
import { Subscription } from '@app/models/Subscription'
import SubscriptionCollection from 'src/app/http/resources/SubscriptionCollection'
import SubscriptionResource from 'src/app/http/resources/SubscriptionResource'
import { User } from '@app/models/User'
import { activateSubscriptionPayment } from '@app/support/subscriptions'
import { verifyTransaction } from '@app/support/paystack'

/**
 * SubscriptionController
 *
 * Self-service premium subscriptions. The user lists plans, starts a subscription
 * (initialising a Paystack charge and redirecting to the hosted page), and the
 * charge is confirmed by webhook and/or the client `verify` redirect — both funnel
 * through the idempotent {@link activateSubscriptionPayment}. Cancellation is
 * end-of-period by default.
 */
export default class SubscriptionController extends BaseController {
    /** GET /plans — active plans with their feature lists, ordered for display. */
    async plans () {
        const plans = await Plan.query()
            .where({ status: 'active' })
            .with('features')
            .orderBy({ sortOrder: 'asc' })
            .get()

        return new PlanCollection({ data: plans as never })
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }

    /** GET /me/subscriptions — the caller's subscriptions, newest first. */
    async mine () {
        const user = this.ctx.req.user!
        const subscriptions = await user.subscriptions()
            .with('plan')
            .orderBy({ createdAt: 'desc' })
            .get()

        return new SubscriptionCollection({ data: subscriptions ?? ([] as any) })
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }

    /** POST /subscriptions — start a subscription; returns the Paystack redirect. */
    async subscribe () {
        const userId = this.ctx.req.user!.id
        const data = await this.validate({ planId: ['required', 'string'], callbackUrl: ['nullable', 'string'] })

        const plan = await Plan.query().find(String(data.planId))
        if (!plan) throw new RequestException('Plan not found', 404)

        const user = await User.query().findOrFail(userId)
        const result = await startSubscription(user, plan, { callbackUrl: data.callbackUrl ?? undefined })

        return {
            status: 'success',
            message: 'Subscription initialized',
            code: 201,
            data: {
                subscriptionId: result.subscription.id,
                reference: result.reference,
                authorizationUrl: result.authorizationUrl,
                accessCode: result.accessCode,
            },
        }
    }

    /** GET /subscriptions/verify/:reference — client-side confirmation after redirect. */
    async verify () {
        const reference = String(this.params.reference)
        const result = await verifyTransaction(reference)

        const subscription = result.status === 'success'
            ? await activateSubscriptionPayment(reference, {
                providerData: result.raw,
                authorizationCode: result.authorizationCode,
                customerEmail: result.customerEmail,
            })
            : null

        return {
            status: 'success',
            message: subscription ? 'Subscription verified' : 'Payment not completed',
            code: 200,
            data: {
                active: subscription?.status === 'active',
                subscriptionStatus: subscription?.status ?? null,
                providerStatus: result.status,
            },
        }
    }

    /** POST /subscriptions/:subscription/cancel — stop renewal at period end. */
    async cancel () {
        const userId = this.ctx.req.user!.id
        const subscription = await Subscription.query().findOrFail(String(this.params.subscription))

        if (subscription.userId !== userId) throw new RequestException('You cannot manage this subscription', 403)

        await cancelSubscription(subscription)

        return new SubscriptionResource(subscription)
            .additional({
                status: 'success',
                message: 'Subscription cancelled',
                code: 200,
            })
    }
}

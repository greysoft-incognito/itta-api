import { BaseController } from '@controllers/BaseController'
import { Subscription } from '@app/models/Subscription'
import SubscriptionCollection from 'src/app/http/resources/SubscriptionCollection'
import SubscriptionResource from 'src/app/http/resources/SubscriptionResource'
import { cancelSubscription } from '@app/support/subscriptions'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

/**
 * Admin/SubscriptionController
 *
 * Operator oversight of premium subscriptions: list/inspect, and cancel on a
 * member's behalf (end-of-period by default, `immediate` to revoke now). Gated by
 * `plans.manage`, host-gated, audited.
 */
export default class AdminSubscriptionController extends BaseController {
    /** GET /admin/subscriptions — paginated, with `?status=` filter. */
    async index () {
        const status = this.query.status ? String(this.query.status) : null

        const paginator = await Subscription.query()
            .when(status, query => query.where({ status: status as string }))
            .with(['plan', 'user'])
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        return new SubscriptionCollection(paginator).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /** GET /admin/subscriptions/:subscription — a single subscription with context. */
    async show () {
        const subscription = await Subscription.query()
            .with(['plan', 'user', 'payments'])
            .findOrFail(String(this.params.subscription))

        return new SubscriptionResource(subscription).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /** POST /admin/subscriptions/:subscription/cancel — cancel on a member's behalf. */
    async cancel () {
        const subscription = await Subscription.query().findOrFail(String(this.params.subscription))
        const immediate = (this.body as { immediate?: unknown }).immediate === true

        await cancelSubscription(subscription, immediate)
        await recordAdminAction(this.ctx, {
            action: 'subscription.cancel', targetType: 'Subscription', targetId: subscription.id,
            meta: { immediate, userId: subscription.userId },
        })

        return new SubscriptionResource(subscription)
            .additional({
                status: 'success',
                message: 'Subscription cancelled',
                code: 200,
            })
    }
}

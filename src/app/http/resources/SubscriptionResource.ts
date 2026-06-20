import { Resource } from 'resora'

function read (model: unknown, key: string): unknown {
    const record = model as { getAttribute?: (k: string) => unknown } & Record<string, unknown>

    return record?.getAttribute?.(key) ?? record?.[key]
}

/**
 * SubscriptionResource
 *
 * A user's subscription with its billing lifecycle. The related plan is included
 * as a compact summary when eager-loaded (`plan`). Card/authorization details are
 * never exposed.
 */
export default class SubscriptionResource extends Resource {
    data () {
        const plan = read(this.resource, 'plan')
        const user = read(this.resource, 'user')

        return {
            id: this.id,
            planId: this.planId,
            status: this.status,
            amount: Number(this.amount ?? 0),
            currency: this.currency ?? 'NGN',
            interval: this.interval,
            autoRenew: Boolean(this.autoRenew),
            cancelAtPeriodEnd: Boolean(this.cancelAtPeriodEnd),
            currentPeriodStart: this.currentPeriodStart ?? null,
            currentPeriodEnd: this.currentPeriodEnd ?? null,
            cancelledAt: this.cancelledAt ?? null,
            userId: this.userId,
            user: user
                ? {
                    id: read(user, 'id'),
                    firstName: read(user, 'firstName') ?? null,
                    lastName: read(user, 'lastName') ?? null,
                    email: read(user, 'email') ?? null,
                }
                : null,
            plan: plan
                ? {
                    id: read(plan, 'id'),
                    code: read(plan, 'code'),
                    name: read(plan, 'name'),
                    audience: read(plan, 'audience'),
                    amount: Number(read(plan, 'amount') ?? 0),
                    interval: read(plan, 'interval'),
                }
                : null,
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}

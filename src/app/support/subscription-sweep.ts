import { activateSubscriptionPayment } from './subscriptions'
import { chargeAuthorization } from './paystack'
import { notify } from './events'
import { Plan } from '@app/models/Plan'
import { randomUUID } from 'node:crypto'
import { Subscription } from '@app/models/Subscription'
import { SubscriptionPayment } from '@app/models/SubscriptionPayment'
import { toSubunit } from './payments'

/** How many days before period end a renewal reminder goes out. */
const REMINDER_WINDOW_DAYS = 3
const DAY_MS = 86_400_000

export interface SubscriptionSweepSummary {
    scanned: number
    renewed: number
    pastDue: number
    expired: number
    remindersSent: number
}

/**
 * Scheduled subscription maintenance — the renewal half of the hybrid billing
 * model. For each active subscription:
 *
 *  - past its period end and set to auto-renew → charge the stored authorization
 *    off-session (chargeAuthorization) and, on success, extend the period +
 *    entitlement via the same idempotent {@link activateSubscriptionPayment} the
 *    webhook uses; on failure, mark it `past_due`.
 *  - past its period end and NOT auto-renewing (cancelled or no saved card) →
 *    mark it `expired` (the entitlement already lapses on its own expiry).
 *  - within the reminder window → emit a one-per-period renewal reminder.
 *
 * Idempotent and meant to run on a schedule (the admin sweep endpoint). Access
 * always lapses correctly via the entitlement's expiry regardless of this run.
 */
export async function sweepSubscriptions (now: number = Date.now()): Promise<SubscriptionSweepSummary> {
    const at = new Date(now)
    const reminderThreshold = new Date(now + REMINDER_WINDOW_DAYS * DAY_MS)
    const subscriptions = (await Subscription.query().where({ status: 'active' }).get()).all()

    const summary: SubscriptionSweepSummary = { scanned: subscriptions.length, renewed: 0, pastDue: 0, expired: 0, remindersSent: 0 }

    for (const subscription of subscriptions) {
        const periodEnd = subscription.currentPeriodEnd ? new Date(subscription.currentPeriodEnd) : null
        if (!periodEnd) continue

        if (periodEnd <= at) {
            const canRenew = subscription.autoRenew && !subscription.cancelAtPeriodEnd && !!subscription.authorizationCode
            if (canRenew) {
                if (await renewSubscription(subscription)) summary.renewed++
                else summary.pastDue++
            } else {
                await expireSubscription(subscription)
                summary.expired++
            }
        } else if (periodEnd <= reminderThreshold) {
            await remindRenewal(subscription, periodEnd)
            summary.remindersSent++
        }
    }

    return summary
}

/** Charge the stored authorization for one more period. Returns whether it settled. */
async function renewSubscription (subscription: Subscription): Promise<boolean> {
    const email = subscription.customerEmail
    if (!email || !subscription.authorizationCode) {
        await markPastDue(subscription)

        return false
    }

    const reference = `sub_${subscription.id}_${randomUUID().slice(0, 8)}`
    await new SubscriptionPayment().fill({
        subscriptionId: subscription.id,
        userId: subscription.userId,
        provider: 'paystack',
        reference,
        status: 'pending',
        purpose: 'renewal',
        amount: subscription.amount,
        currency: subscription.currency,
    }).save()

    try {
        const result = await chargeAuthorization({
            email,
            amountSubunit: toSubunit(subscription.amount),
            authorizationCode: subscription.authorizationCode,
            reference,
            currency: subscription.currency,
            metadata: { subscriptionId: subscription.id, userId: subscription.userId, kind: 'subscription', purpose: 'renewal' },
        })

        if (result.status === 'success') {
            // Reuse the webhook/verify activation path — extends the period + entitlement
            // and flips the payment to success, idempotently.
            await activateSubscriptionPayment(reference, {
                providerData: result.raw,
                authorizationCode: result.authorizationCode,
                customerEmail: result.customerEmail,
            })

            return true
        }
    } catch {
        // Provider/API error — treated the same as a decline below.
    }

    await SubscriptionPayment.query().where({ reference }).update({ status: 'failed' })
    await markPastDue(subscription)

    return false
}

/** Flag a subscription whose renewal charge failed; the member must re-pay. */
async function markPastDue (subscription: Subscription): Promise<void> {
    await subscription.fill({ status: 'past_due' }).save()
    await notify({
        userId: subscription.userId,
        type: 'subscription-past-due',
        title: 'Subscription payment failed',
        description: 'We couldn’t renew your subscription. Update your payment to keep your benefits.',
        actionLink: '/settings/subscription',
        meta: { subscriptionId: subscription.id },
        dedupeKey: `subscription-past-due:${subscription.id}:${subscription.currentPeriodEnd ?? ''}`,
    })
}

/** End a non-renewing subscription whose period has elapsed. */
async function expireSubscription (subscription: Subscription): Promise<void> {
    await subscription.fill({ status: 'expired' }).save()
    await notify({
        userId: subscription.userId,
        type: 'subscription-expired',
        title: 'Subscription ended',
        description: 'Your premium subscription has ended. Resubscribe any time to restore your benefits.',
        actionLink: '/settings/subscription',
        meta: { subscriptionId: subscription.id },
        dedupeKey: `subscription-expired:${subscription.id}:${subscription.currentPeriodEnd ?? ''}`,
    })
}

/** A one-per-period heads-up that a subscription is about to renew or end. */
async function remindRenewal (subscription: Subscription, periodEnd: Date): Promise<void> {
    const plan = await Plan.query().find(subscription.planId)
    const renews = subscription.autoRenew && !subscription.cancelAtPeriodEnd
    const when = periodEnd.toLocaleDateString()

    await notify({
        userId: subscription.userId,
        type: 'subscription-renewal',
        title: renews ? 'Subscription renews soon' : 'Subscription ending soon',
        description: renews
            ? `Your ${plan?.name ?? 'premium'} subscription renews on ${when}.`
            : `Your ${plan?.name ?? 'premium'} subscription ends on ${when}.`,
        actionLink: '/settings/subscription',
        meta: { subscriptionId: subscription.id, periodEnd: periodEnd.toISOString() },
        dedupeKey: `subscription-renewal:${subscription.id}:${periodEnd.toISOString()}`,
    })
}

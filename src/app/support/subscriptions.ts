import { BillingCycle, Plan, PlanInterval } from '@app/models/Plan'

import { Entitlement } from '@app/models/Entitlement'
import { RequestException } from '@arkstack/common'
import { Subscription } from '@app/models/Subscription'
import { SubscriptionPayment } from '@app/models/SubscriptionPayment'
import { User } from '@app/models/User'
import { grantEntitlement } from './entitlements'
import { initializeTransaction } from './paystack'
import { notify } from './events'
import { randomUUID } from 'node:crypto'
import { toSubunit } from './payments'

/** Advance a date by a plan interval (calendar months/years, not fixed days). */
export function addInterval(start: Date, interval: PlanInterval): Date {
  const end = new Date(start)

  if (interval === 'yearly') end.setFullYear(end.getFullYear() + 1)
  else if (interval === 'quarterly') end.setMonth(end.getMonth() + 3)
  else end.setMonth(end.getMonth() + 1)

  return end
}

export interface StartSubscriptionResult {
  subscription: Subscription
  reference: string
  authorizationUrl: string
  accessCode: string
}

/**
 * Begin a subscription: create a pending [[Subscription]] + [[SubscriptionPayment]]
 * and initialize a Paystack charge for the first period. The caller redirects the
 * user to `authorizationUrl`; the charge is confirmed by webhook / verify, which
 * calls {@link activateSubscriptionPayment}.
 */
export async function startSubscription(
  user: User,
  plan: Plan,
  options: { callbackUrl?: string; billingCycle?: BillingCycle } = {},
): Promise<StartSubscriptionResult> {
  if (plan.status !== 'active') throw new RequestException('This plan is not available', 422)

  if (plan.audience !== user.role) {
    throw new RequestException(`This plan is for ${plan.audience}s`, 422)
  }

  if (plan.isDefault) throw new RequestException('You’re already on this plan', 422)

  // Billing off = listed (often free for a launch period) but granted by the team.
  if (!plan.billingEnabled) {
    throw new RequestException('This plan isn’t open for purchase yet', 422)
  }

  const cycle: BillingCycle = options.billingCycle ?? 'monthly'
  const price = cycle === 'yearly' ? plan.priceFor('yearly') : Number(plan.amount ?? 0)
  const interval: PlanInterval = cycle === 'yearly' ? 'yearly' : plan.interval

  if (price == null) throw new RequestException('This plan isn’t sold yearly', 422)

  if (!(price > 0)) throw new RequestException('This plan has no price to pay', 422)

  const subscription = await new Subscription()
    .fill({
      userId: user.id,
      planId: plan.id,
      status: 'pending',
      amount: price,
      currency: plan.currency,
      interval,
      autoRenew: true,
      cancelAtPeriodEnd: false,
      customerEmail: user.email,
    })
    .save()

  const reference = `sub_${subscription.id}_${randomUUID().slice(0, 8)}`

  let init

  try {
    init = await initializeTransaction({
      email: user.email,
      amountSubunit: toSubunit(price),
      reference,
      currency: plan.currency,
      callbackUrl: options.callbackUrl,
      metadata: {
        subscriptionId: subscription.id,
        userId: user.id,
        planCode: plan.code,
        kind: 'subscription',
      },
    })
  } catch (error) {
    // Don't leave an orphan pending subscription behind when the charge can't start.
    await subscription.delete()
    throw error
  }

  await new SubscriptionPayment()
    .fill({
      subscriptionId: subscription.id,
      userId: user.id,
      provider: 'paystack',
      reference,
      status: 'pending',
      purpose: 'initial',
      amount: price,
      currency: plan.currency,
      authorizationUrl: init.authorizationUrl,
    })
    .save()

  return {
    subscription,
    reference,
    authorizationUrl: init.authorizationUrl,
    accessCode: init.accessCode,
  }
}

interface ChargeConfirmation {
  providerData?: Record<string, unknown> | null
  authorizationCode?: string | null
  customerEmail?: string | null
}

/** Pull the reusable authorization + customer email out of a Paystack charge payload. */
function readAuthorization(data: Record<string, unknown> | null | undefined): {
  code: string | null
  email: string | null
} {
  const authorization = (data?.authorization ?? null) as { authorization_code?: string } | null
  const customer = (data?.customer ?? null) as { email?: string } | null

  return { code: authorization?.authorization_code ?? null, email: customer?.email ?? null }
}

/**
 * Apply a confirmed subscription charge, idempotently. The payment's
 * pending→success transition is the guard so a replayed webhook (or a verify
 * racing it) finds the payment already `success` and no-ops. Activates the
 * subscription for one period, grants/extends the entitlement, and stores the
 * reusable authorization for hybrid renewal.
 *
 * Returns the subscription when the reference is a known subscription payment,
 * else null (so the caller can fall through to the order payment path).
 */
export async function activateSubscriptionPayment(
  reference: string,
  confirmation: ChargeConfirmation = {},
): Promise<Subscription | null> {
  const payment = await SubscriptionPayment.query().where({ reference }).first()

  if (!payment) return null

  const subscription = await Subscription.query().find(payment.subscriptionId)

  if (!subscription) return null

  if (payment.status === 'success') return subscription

  const fromData = readAuthorization(confirmation.providerData)
  const authorizationCode = confirmation.authorizationCode ?? fromData.code
  const customerEmail =
    confirmation.customerEmail ?? fromData.email ?? subscription.customerEmail ?? null

  const periodStart = new Date()
  const periodEnd = addInterval(periodStart, subscription.interval)

  const plan = await Plan.query().find(subscription.planId)

  await Subscription.transaction(async () => {
    await payment
      .fill({
        status: 'success',
        providerData: confirmation.providerData ?? null,
        periodStart,
        periodEnd,
      })
      .save()

    let entitlementId = subscription.entitlementId ?? null

    if (plan) {
      const entitlement = await grantEntitlement(subscription.userId, plan.entitlementPlan, {
        source: 'billing',
        expiresAt: periodEnd.toISOString(),
      })
      // grantEntitlement returns an existing active grant unchanged — extend its
      // expiry to the new period end (but never shorten an open-ended grant). Use a
      // query-builder update: the model's computed `active` column can't be saved.
      const currentExpiry = entitlement.expiresAt ? new Date(entitlement.expiresAt) : null

      if (currentExpiry && currentExpiry < periodEnd) {
        await Entitlement.query()
          .where({ id: entitlement.id })
          .update({ expiresAt: periodEnd.toISOString(), source: 'billing' })
      }
      entitlementId = entitlement.id
    }

    await subscription
      .fill({
        status: 'active',
        entitlementId,
        currentPeriodStart: periodStart,
        currentPeriodEnd: periodEnd,
        authorizationCode,
        authorizationData:
          (confirmation.providerData?.authorization as Record<string, unknown> | undefined) ?? null,
        customerEmail,
      })
      .save()
  })

  await notify({
    userId: subscription.userId,
    type: 'subscription-active',
    title: 'Subscription active',
    description: `Your ${plan?.name ?? 'premium'} subscription is now active.`,
    actionLink: '/settings/subscription',
    meta: { subscriptionId: subscription.id, planId: subscription.planId },
    dedupeKey: `subscription-active:${payment.id}`,
  })

  return subscription
}

/**
 * Cancel a subscription. Default is end-of-period: auto-renew stops and the
 * entitlement runs until its expiry. `immediate` revokes the entitlement now.
 */
export async function cancelSubscription(
  subscription: Subscription,
  immediate = false,
): Promise<Subscription> {
  await subscription
    .fill({
      autoRenew: false,
      cancelAtPeriodEnd: true,
      cancelledAt: new Date(),
      ...(immediate ? { status: 'cancelled' as const } : {}),
    })
    .save()

  if (immediate && subscription.entitlementId) {
    const entitlement = await Entitlement.query().find(subscription.entitlementId)

    if (entitlement) await entitlement.fill({ status: 'revoked', revokedAt: new Date() }).save()
  }

  return subscription
}

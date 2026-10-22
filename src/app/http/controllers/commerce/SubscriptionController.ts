import { cancelSubscription, startSubscription } from '@app/support/subscriptions'

import { BaseController } from '@controllers/BaseController'
import { GenericResource } from 'resora'
import { BillingCycle, COMMISSION_KINDS, Plan, PlanAudience } from '@app/models/Plan'
import { FEATURE_CATALOG, allowanceFrom, effectivePlan, heldPlans } from '@app/support/features'
import { providerCommissionBps } from '@app/support/commission'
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
  async plans() {
    const plans = await Plan.query()
      .where({ status: 'active' })
      .with('features')
      .orderBy({ sortOrder: 'asc' })
      .get()

    return new PlanCollection({ data: plans as never }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * GET /me/plan — the caller's effective plan for an audience (default: their
   * role), what its enforced features allow, and — for providers — the
   * commission they pay per transaction kind.
   */
  async myPlan() {
    const user = this.ctx.req.user!
    const audience = String(this.query.audience ?? user.role) as PlanAudience
    const plan = await effectivePlan(user.id, audience)
    const held = await heldPlans(user.id, audience)
    const allowances = Object.fromEntries(
      FEATURE_CATALOG.filter(
        (entry) => entry.enforced && (entry.audience === audience || entry.audience === 'any'),
      ).map((entry) => [entry.key, allowanceFrom(held, entry.key)]),
    )
    const commission =
      audience === 'client'
        ? null
        : Object.fromEntries(
            await Promise.all(
              COMMISSION_KINDS.map(
                async (kind) =>
                  [kind, await providerCommissionBps(user.id, audience, kind)] as const,
              ),
            ),
          )

    return new GenericResource({
      audience,
      plan: plan
        ? { id: plan.id ?? null, code: plan.code, name: plan.name, rank: plan.rank }
        : null,
      allowances,
      commission,
    }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /me/subscriptions — the caller's subscriptions, newest first. */
  async mine() {
    const user = this.ctx.req.user!
    const subscriptions = await user
      .subscriptions()
      .with('plan')
      .orderBy({ createdAt: 'desc' })
      .get()

    return new SubscriptionCollection({ data: subscriptions ?? ([] as any) }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** POST /subscriptions — start a subscription; returns the Paystack redirect. */
  async subscribe() {
    const userId = this.ctx.req.user!.id
    const data = await this.validate({
      planId: ['required', 'string'],
      billingCycle: ['nullable', 'in:monthly,yearly'],
      callbackUrl: ['nullable', 'string'],
    })

    const plan = await Plan.query().find(String(data.planId))

    if (!plan) throw new RequestException('Plan not found', 404)

    const user = await User.query().findOrFail(userId)
    const result = await startSubscription(user, plan, {
      callbackUrl: data.callbackUrl ?? undefined,
      billingCycle: (data.billingCycle as BillingCycle | null) ?? 'monthly',
    })

    return new GenericResource({
      subscriptionId: result.subscription.id,
      reference: result.reference,
      authorizationUrl: result.authorizationUrl,
      accessCode: result.accessCode,
    })
      .additional({
        status: 'success',
        message: 'Subscription initialized',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /** GET /subscriptions/verify/:reference — client-side confirmation after redirect. */
  async verify() {
    const reference = String(this.params.reference)
    const result = await verifyTransaction(reference)

    const subscription =
      result.status === 'success'
        ? await activateSubscriptionPayment(reference, {
            providerData: result.raw,
            authorizationCode: result.authorizationCode,
            customerEmail: result.customerEmail,
          })
        : null

    return new GenericResource({
      active: subscription?.status === 'active',
      subscriptionStatus: subscription?.status ?? null,
      providerStatus: result.status,
    }).additional({
      status: 'success',
      message: subscription ? 'Subscription verified' : 'Payment not completed',
      code: 200,
    })
  }

  /** POST /subscriptions/:subscription/cancel — stop renewal at period end. */
  async cancel() {
    const userId = this.ctx.req.user!.id
    const subscription = await Subscription.query().findOrFail(String(this.params.subscription))

    if (subscription.userId !== userId)
      throw new RequestException('You cannot manage this subscription', 403)

    await cancelSubscription(subscription)

    return new SubscriptionResource(subscription).additional({
      status: 'success',
      message: 'Subscription cancelled',
      code: 200,
    })
  }
}

import { Resource } from 'resora'

function read(model: unknown, key: string): unknown {
  const record = model as { getAttribute?: (k: string) => unknown } & Record<string, unknown>

  return record?.getAttribute?.(key) ?? record?.[key]
}

/**
 * PlanResource
 *
 * A subscription plan with its feature list (eager-load `features`). Amount is
 * whole naira; the frontend formats it. `features[].included` false renders a
 * feature the plan does not grant.
 */
export default class PlanResource extends Resource {
  data() {
    const features = (read(this.resource, 'features') ?? []) as unknown[]

    return {
      id: this.id,
      code: this.code,
      name: this.name,
      description: this.description ?? null,
      audience: this.audience,
      entitlementPlan: this.entitlementPlan,
      amount: Number(this.amount ?? 0),
      annualAmount: this.annualAmount == null ? null : Number(this.annualAmount),
      currency: this.currency ?? 'NGN',
      interval: this.interval,
      billingEnabled: Boolean(this.billingEnabled),
      isDefault: Boolean(this.isDefault),
      rank: Number(this.rank ?? 0),
      commissionBps: this.commissionBps ?? null,
      status: this.status,
      sortOrder: Number(this.sortOrder ?? 0),
      features: features
        .map((feature) => ({
          id: read(feature, 'id'),
          key: read(feature, 'key'),
          label: read(feature, 'label'),
          description: read(feature, 'description') ?? null,
          included: Boolean(read(feature, 'included')),
          quota: (read(feature, 'quota') ?? null) as number | null,
          sortOrder: Number(read(feature, 'sortOrder') ?? 0),
        }))
        .sort((a, b) => a.sortOrder - b.sortOrder),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}

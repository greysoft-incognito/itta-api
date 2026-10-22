import { COMMISSION_KINDS, CommissionRates, Plan } from '@app/models/Plan'
import { FEATURE_CATALOG, invalidatePlanCatalog } from '@app/support/features'

import { BaseController } from '@controllers/BaseController'
import { GenericResource } from 'resora'
import PlanCollection from 'src/app/http/resources/PlanCollection'
import { PlanFeature } from '@app/models/PlanFeature'
import PlanResource from 'src/app/http/resources/PlanResource'
import { RequestException } from '@arkstack/common'
import { Subscription } from '@app/models/Subscription'
import { recordAdminAction } from '@app/support/admin-audit'

const AUDIENCES = ['client', 'tailor', 'seller']
const INTERVALS = ['monthly', 'quarterly', 'yearly']
const STATUSES = ['active', 'inactive']

/** Validation shared by create and update (everything optional on update). */
const PLAN_RULES = {
  description: ['nullable', 'string'],
  annualAmount: ['nullable', 'integer', 'min:0'],
  currency: ['nullable', 'string'],
  billingEnabled: ['nullable', 'boolean'],
  isDefault: ['nullable', 'boolean'],
  rank: ['nullable', 'integer', 'min:0'],
  status: ['nullable', `in:${STATUSES.join(',')}`],
  sortOrder: ['nullable', 'integer'],
}

interface FeatureInput {
  key?: unknown
  label?: unknown
  description?: unknown
  included?: unknown
  quota?: unknown
  sortOrder?: unknown
}

/**
 * Admin/PlanController
 *
 * Operator CRUD for subscription plans + their feature flags. Gated by
 * `plans.manage`, host-gated, audited. A plan's `features` array (when supplied on
 * create/update) replaces the plan's feature set wholesale, so the admin form can
 * edit everything in one request.
 */
export default class AdminPlanController extends BaseController {
  /** GET /admin/plans/feature-catalog — the assignable feature-key vocabulary. */
  async featureCatalog() {
    return new GenericResource(FEATURE_CATALOG).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /admin/plans — every plan with its features, display order. */
  async index() {
    const plans = await Plan.query().with('features').orderBy({ sortOrder: 'asc' }).get()

    return new PlanCollection({ data: plans as never }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /admin/plans/:plan — a single plan with its features. */
  async show() {
    const plan = await Plan.query().with('features').findOrFail(String(this.params.plan))

    return new PlanResource(plan).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** POST /admin/plans — create a plan (+ optional features). */
  async store() {
    const data = await this.validate({
      ...PLAN_RULES,
      code: ['required', 'string'],
      name: ['required', 'string'],
      audience: ['required', `in:${AUDIENCES.join(',')}`],
      entitlementPlan: ['nullable', 'string'],
      amount: ['required', 'integer', 'min:0'],
      interval: ['required', `in:${INTERVALS.join(',')}`],
    })

    if (!/^[a-z0-9_]+$/.test(String(data.code))) {
      throw new RequestException('Plan codes use lowercase letters, numbers and underscores', 422)
    }

    if (
      await Plan.query()
        .where({ code: String(data.code) })
        .first()
    ) {
      throw new RequestException('A plan with this code already exists', 422)
    }

    const plan = await new Plan()
      .fill({
        code: String(data.code),
        name: String(data.name),
        description: data.description ?? null,
        audience: data.audience,
        // The entitlement a subscription grants; the plan's own code unless set.
        entitlementPlan: data.entitlementPlan ?? String(data.code),
        amount: Number(data.amount),
        annualAmount: data.annualAmount ?? null,
        currency: data.currency ?? 'NGN',
        interval: data.interval,
        billingEnabled: data.billingEnabled ?? true,
        isDefault: data.isDefault ?? false,
        rank: data.rank ?? 0,
        commissionBps: this.commissionInput(),
        status: data.status ?? 'active',
        sortOrder: data.sortOrder ?? 0,
      })
      .save()

    await this.keepSingleDefault(plan)

    await this.syncFeatures(plan)
    invalidatePlanCatalog()
    await recordAdminAction(this.ctx, {
      action: 'plan.create',
      targetType: 'Plan',
      targetId: plan.id,
      meta: { code: plan.code },
    })

    return new PlanResource(await Plan.query().with('features').findOrFail(plan.id))
      .additional({
        status: 'success',
        message: 'Plan created',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /** PATCH /admin/plans/:plan — update plan fields and/or replace features. */
  async update() {
    const plan = await Plan.query().findOrFail(String(this.params.plan))
    const data = await this.validate({
      ...PLAN_RULES,
      name: ['nullable', 'string'],
      audience: ['nullable', `in:${AUDIENCES.join(',')}`],
      entitlementPlan: ['nullable', 'string'],
      amount: ['nullable', 'integer', 'min:0'],
      interval: ['nullable', `in:${INTERVALS.join(',')}`],
    })

    // Apply only the fields actually present in the request body.
    const fields = [
      'name',
      'description',
      'audience',
      'entitlementPlan',
      'amount',
      'annualAmount',
      'currency',
      'interval',
      'billingEnabled',
      'isDefault',
      'rank',
      'status',
      'sortOrder',
    ] as const
    const patch: Record<string, unknown> = {}

    for (const field of fields) {
      if (field in this.body) patch[field] = data[field as keyof typeof data]
    }
    if ('commissionBps' in this.body) patch.commissionBps = this.commissionInput()

    if (Object.keys(patch).length) await plan.fill(patch).save()
    await this.keepSingleDefault(plan)

    await this.syncFeatures(plan)
    invalidatePlanCatalog()
    await recordAdminAction(this.ctx, {
      action: 'plan.update',
      targetType: 'Plan',
      targetId: plan.id,
      meta: { fields: Object.keys(patch) },
    })

    return new PlanResource(await Plan.query().with('features').findOrFail(plan.id)).additional({
      status: 'success',
      message: 'Plan updated',
      code: 200,
    })
  }

  /** DELETE /admin/plans/:plan — remove a plan with no subscriptions. */
  async destroy() {
    const plan = await Plan.query().findOrFail(String(this.params.plan))

    if (await Subscription.query().where({ planId: plan.id }).first()) {
      throw new RequestException(
        'Cannot delete a plan that has subscriptions; set it inactive instead',
        422,
      )
    }

    for (const feature of (await PlanFeature.query().where({ planId: plan.id }).get()).all()) {
      await feature.delete()
    }
    await plan.delete()
    invalidatePlanCatalog()
    await recordAdminAction(this.ctx, {
      action: 'plan.delete',
      targetType: 'Plan',
      targetId: plan.id,
      meta: { code: plan.code },
    })

    return new GenericResource({ id: plan.id }).additional({
      status: 'success',
      message: 'Plan deleted',
      code: 200,
    })
  }

  /**
   * The request's `commissionBps` ({ kind: bps }) — unknown kinds dropped, values
   * clamped to 0–10000. Null/absent kinds fall back to the global defaults.
   */
  private commissionInput(): CommissionRates | null {
    const raw = (this.body as { commissionBps?: unknown }).commissionBps

    if (!raw || typeof raw !== 'object') return null

    const rates: CommissionRates = {}

    for (const kind of COMMISSION_KINDS) {
      const value = (raw as Record<string, unknown>)[kind]

      if (value == null || value === '') continue
      const bps = Number(value)

      if (!Number.isFinite(bps)) {
        throw new RequestException(`Commission "${kind}" must be a number of bps`, 422)
      }
      rates[kind] = Math.max(0, Math.min(10_000, Math.round(bps)))
    }

    return Object.keys(rates).length ? rates : null
  }

  /** One default (Free) plan per audience: making this the default unsets the others. */
  private async keepSingleDefault(plan: Plan): Promise<void> {
    if (!plan.isDefault) return

    const others = await Plan.query()
      .where({ audience: plan.audience, isDefault: true })
      .where('id', '!=', plan.id)
      .get()

    for (const other of others.all()) await other.fill({ isDefault: false }).save()
  }

  /**
   * Replace a plan's features with the request's `features` array, if present.
   * Absent → features left untouched; empty array → all features removed.
   */
  private async syncFeatures(plan: Plan): Promise<void> {
    const features = (this.body as { features?: unknown }).features

    if (!Array.isArray(features)) return

    await PlanFeature.query().where({ planId: plan.id }).delete()

    let order = 0

    for (const raw of features as FeatureInput[]) {
      if (!raw?.key || !raw?.label) continue
      await new PlanFeature()
        .fill({
          planId: plan.id,
          key: String(raw.key),
          label: String(raw.label),
          description: raw.description != null ? String(raw.description) : null,
          included: raw.included !== false,
          quota: raw.quota != null ? Number(raw.quota) : null,
          sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : order,
        })
        .save()
      order++
    }
  }
}

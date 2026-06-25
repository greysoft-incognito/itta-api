import { BaseController } from '@controllers/BaseController'
import { FEATURE_CATALOG } from '@app/support/features'
import { Plan } from '@app/models/Plan'
import PlanCollection from 'src/app/http/resources/PlanCollection'
import { PlanFeature } from '@app/models/PlanFeature'
import PlanResource from 'src/app/http/resources/PlanResource'
import { RequestException } from '@arkstack/common'
import { Subscription } from '@app/models/Subscription'
import { recordAdminAction } from '@app/support/admin-audit'

const AUDIENCES = ['client', 'creator']
const INTERVALS = ['monthly', 'quarterly', 'yearly']
const STATUSES = ['active', 'inactive']
const ENTITLEMENT_PLANS = ['itta_plus', 'creator_pro']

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
    async featureCatalog () {
        return { status: 'success', message: 'OK', code: 200, data: FEATURE_CATALOG }
    }

    /** GET /admin/plans — every plan with its features, display order. */
    async index () {
        const plans = await Plan.query().with('features').orderBy({ sortOrder: 'asc' }).get()

        return new PlanCollection({ data: plans as never })
            .additional({
                status: 'success',
                message: 'OK',
                code: 200,
            })
    }

    /** GET /admin/plans/:plan — a single plan with its features. */
    async show () {
        const plan = await Plan.query().with('features').findOrFail(String(this.params.plan))

        return new PlanResource(plan).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /** POST /admin/plans — create a plan (+ optional features). */
    async store () {
        const data = await this.validate({
            code: ['required', 'string'],
            name: ['required', 'string'],
            description: ['nullable', 'string'],
            audience: ['required', `in:${AUDIENCES.join(',')}`],
            entitlementPlan: ['required', `in:${ENTITLEMENT_PLANS.join(',')}`],
            amount: ['required', 'integer'],
            currency: ['nullable', 'string'],
            interval: ['required', `in:${INTERVALS.join(',')}`],
            status: ['nullable', `in:${STATUSES.join(',')}`],
            sortOrder: ['nullable', 'integer'],
        })

        if (await Plan.query().where({ code: String(data.code) }).first()) {
            throw new RequestException('A plan with this code already exists', 422)
        }

        const plan = await new Plan().fill({
            code: String(data.code),
            name: String(data.name),
            description: data.description ?? null,
            audience: data.audience,
            entitlementPlan: data.entitlementPlan,
            amount: Number(data.amount),
            currency: data.currency ?? 'NGN',
            interval: data.interval,
            status: data.status ?? 'active',
            sortOrder: data.sortOrder ?? 0,
        }).save()

        await this.syncFeatures(plan)
        await recordAdminAction(this.ctx, {
            action: 'plan.create', targetType: 'Plan', targetId: plan.id, meta: { code: plan.code },
        })

        return new PlanResource(await Plan.query().with('features').findOrFail(plan.id))
            .additional({
                status: 'success',
                message: 'Plan created',
                code: 201,
            })
            .response().setStatusCode(201)
    }

    /** PATCH /admin/plans/:plan — update plan fields and/or replace features. */
    async update () {
        const plan = await Plan.query().findOrFail(String(this.params.plan))
        const data = await this.validate({
            name: ['nullable', 'string'],
            description: ['nullable', 'string'],
            audience: ['nullable', `in:${AUDIENCES.join(',')}`],
            entitlementPlan: ['nullable', `in:${ENTITLEMENT_PLANS.join(',')}`],
            amount: ['nullable', 'integer'],
            currency: ['nullable', 'string'],
            interval: ['nullable', `in:${INTERVALS.join(',')}`],
            status: ['nullable', `in:${STATUSES.join(',')}`],
            sortOrder: ['nullable', 'integer'],
        })

        // Apply only the fields actually present in the request body.
        const fields = ['name', 'description', 'audience', 'entitlementPlan', 'amount', 'currency', 'interval', 'status', 'sortOrder'] as const
        const patch: Record<string, unknown> = {}
        for (const field of fields) {
            if (field in this.body) patch[field] = data[field as keyof typeof data]
        }
        if (Object.keys(patch).length) await plan.fill(patch).save()

        await this.syncFeatures(plan)
        await recordAdminAction(this.ctx, {
            action: 'plan.update', targetType: 'Plan', targetId: plan.id, meta: { fields: Object.keys(patch) },
        })

        return new PlanResource(await Plan.query().with('features').findOrFail(plan.id))
            .additional({
                status: 'success',
                message: 'Plan updated',
                code: 200,
            })
    }

    /** DELETE /admin/plans/:plan — remove a plan with no subscriptions. */
    async destroy () {
        const plan = await Plan.query().findOrFail(String(this.params.plan))

        if (await Subscription.query().where({ planId: plan.id }).first()) {
            throw new RequestException('Cannot delete a plan that has subscriptions; set it inactive instead', 422)
        }

        for (const feature of (await PlanFeature.query().where({ planId: plan.id }).get()).all()) {
            await feature.delete()
        }
        await plan.delete()
        await recordAdminAction(this.ctx, {
            action: 'plan.delete', targetType: 'Plan', targetId: plan.id, meta: { code: plan.code },
        })

        return { status: 'success', message: 'Plan deleted', code: 200, data: { id: plan.id } }
    }

    /**
     * Replace a plan's features with the request's `features` array, if present.
     * Absent → features left untouched; empty array → all features removed.
     */
    private async syncFeatures (plan: Plan): Promise<void> {
        const features = (this.body as { features?: unknown }).features
        if (!Array.isArray(features)) return

        // arkormx `.delete()` removes only the first match, so clear each existing row.
        for (const existing of (await PlanFeature.query().where({ planId: plan.id }).get()).all()) {
            await existing.delete()
        }

        let order = 0
        for (const raw of features as FeatureInput[]) {
            if (!raw?.key || !raw?.label) continue
            await new PlanFeature().fill({
                planId: plan.id,
                key: String(raw.key),
                label: String(raw.label),
                description: raw.description != null ? String(raw.description) : null,
                included: raw.included !== false,
                quota: raw.quota != null ? Number(raw.quota) : null,
                sortOrder: Number.isFinite(Number(raw.sortOrder)) ? Number(raw.sortOrder) : order,
            }).save()
            order++
        }
    }
}

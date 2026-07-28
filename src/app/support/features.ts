import { Entitlement, EntitlementPlan } from '@app/models/Entitlement'

import { Plan } from '@app/models/Plan'
import { PlanFeature } from '@app/models/PlanFeature'

/**
 * Premium feature flags. Each key is a capability the app gates on; a user holds a
 * key when an active entitlement maps to a plan whose (included) features list it.
 * The blueprint below is also the seed source ({@link IttaDemoSeeder}) and the
 * static fallback used when no DB plan row exists yet (e.g. admin-granted
 * entitlements or unseeded test DBs), so gating works without seeding.
 */
export const FEATURE_KEYS = {
    PREMIUM_CATALOGS: 'premium_catalogs',
    UNLIMITED_MEASUREMENTS: 'unlimited_measurements',
    PRIORITY_BIDS: 'priority_bids',
    REDUCED_FEES: 'reduced_fees',
    EXPANDED_WISHLIST: 'expanded_wishlist',
    BOOSTED_VISIBILITY: 'boosted_visibility',
    PRO_BADGE: 'pro_badge',
    GATED_PORTFOLIO: 'gated_portfolio',
    ADVANCED_ANALYTICS: 'advanced_analytics',
    FEATURED_PLACEMENT: 'featured_placement',
    UNLIMITED_BIDS: 'unlimited_bids',
} as const

export type FeatureKey = (typeof FEATURE_KEYS)[keyof typeof FEATURE_KEYS]

export interface PlanFeatureBlueprint {
    key: FeatureKey
    label: string
    description: string
}

/**
 * The canonical catalogue of assignable feature keys — the controlled vocabulary
 * the admin plan editor offers in its "add feature" dropdown (served via the API
 * so the client never hard-codes the list). `audience` hints which plan kind a
 * feature is meant for; `label`/`description` seed the row when a key is picked.
 */
export const FEATURE_CATALOG: {
    key: FeatureKey,
    label: string,
    description: string,
    audience: 'client' | 'tailor'
}[] = [
        {
            key: FEATURE_KEYS.PREMIUM_CATALOGS,
            label: 'Premium catalogs',
            description: 'See and request designs from premium-only catalogs.',
            audience: 'client'
        },
        {
            key: FEATURE_KEYS.UNLIMITED_MEASUREMENTS,
            label: 'Unlimited measurement profiles',
            description: 'Save as many bodies as you need.',
            audience: 'client'
        },
        {
            key: FEATURE_KEYS.PRIORITY_BIDS,
            label: 'Priority in bid feeds',
            description: 'Your sew posts get surfaced first to top tailors.',
            audience: 'client'
        },
        {
            key: FEATURE_KEYS.REDUCED_FEES,
            label: 'Reduced marketplace fees',
            description: '0% platform fee on fabric orders.',
            audience: 'client'
        },
        {
            key: FEATURE_KEYS.EXPANDED_WISHLIST,
            label: 'Expanded wishlist',
            description: 'Save unlimited designs across catalogs.',
            audience: 'client'
        },
        {
            key: FEATURE_KEYS.BOOSTED_VISIBILITY,
            label: 'Boosted search visibility',
            description: 'Your profile ranks higher in client discovery.',
            audience: 'tailor'
        },
        {
            key: FEATURE_KEYS.PRO_BADGE,
            label: 'PRO badge',
            description: 'Trust signal — clients pick PRO tailors 3× more often.',
            audience: 'tailor'
        },
        {
            key: FEATURE_KEYS.GATED_PORTFOLIO,
            label: 'Premium catalogs',
            description: 'Gate part of your portfolio behind Itta Plus.',
            audience: 'tailor'
        },
        {
            key: FEATURE_KEYS.ADVANCED_ANALYTICS,
            label: 'Advanced analytics',
            description: 'See profile views, conversion and churn in one place.',
            audience: 'tailor'
        },
        {
            key: FEATURE_KEYS.FEATURED_PLACEMENT,
            label: 'Featured placement',
            description: 'Periodic placement on the home carousel.',
            audience: 'tailor'
        },
        {
            key: FEATURE_KEYS.UNLIMITED_BIDS,
            label: 'Unlimited bids',
            description: 'Bid on as many public posts as you want.',
            audience: 'tailor'
        },
    ]

export interface PlanBlueprint {
    code: string
    name: string
    description: string
    audience: 'client' | 'tailor'
    entitlementPlan: EntitlementPlan
    amount: number
    interval: 'monthly' | 'quarterly' | 'yearly'
    sortOrder: number
    features: PlanFeatureBlueprint[]
}

/**
 * The canonical default plans. Mirrors the pricing + feature copy the frontend
 * previously hard-coded, now the single data-driven source. Admins can edit the
 * persisted rows; this stays the seed + fallback.
 */
export const PLAN_BLUEPRINTS: PlanBlueprint[] = [
    {
        code: 'itta_plus',
        name: 'Itta Plus',
        description: 'Premium designs and a smoother experience for clients.',
        audience: 'client',
        entitlementPlan: 'itta_plus',
        amount: 2500,
        interval: 'monthly',
        sortOrder: 1,
        features: [
            {
                key: FEATURE_KEYS.PREMIUM_CATALOGS,
                label: 'Premium catalogs',
                description: 'See and request designs from premium-only catalogs.'
            },
            {
                key: FEATURE_KEYS.UNLIMITED_MEASUREMENTS,
                label: 'Unlimited measurement profiles',
                description: 'Save as many bodies as you need.'
            },
            {
                key: FEATURE_KEYS.PRIORITY_BIDS,
                label: 'Priority in bid feeds',
                description: 'Your sew posts get surfaced first to top tailors.'
            },
            {
                key: FEATURE_KEYS.REDUCED_FEES,
                label: 'Reduced marketplace fees',
                description: '0% platform fee on fabric orders.'
            },
            {
                key: FEATURE_KEYS.EXPANDED_WISHLIST,
                label: 'Expanded wishlist',
                description: 'Save unlimited designs across catalogs.'
            },
        ],
    },
    {
        code: 'tailor_pro',
        name: 'Itta Pro',
        description: 'More visibility and the tools to manage scale for tailors.',
        audience: 'tailor',
        entitlementPlan: 'tailor_pro',
        amount: 4500,
        interval: 'monthly',
        sortOrder: 2,
        features: [
            {
                key: FEATURE_KEYS.BOOSTED_VISIBILITY,
                label: 'Boosted search visibility',
                description: 'Your profile ranks higher in client discovery.'
            },
            {
                key: FEATURE_KEYS.PRO_BADGE,
                label: 'PRO badge',
                description: 'Trust signal — clients pick PRO tailors 3× more often.'
            },
            {
                key: FEATURE_KEYS.GATED_PORTFOLIO,
                label: 'Premium catalogs',
                description: 'Gate part of your portfolio behind Itta Plus.'
            },
            {
                key: FEATURE_KEYS.ADVANCED_ANALYTICS,
                label: 'Advanced analytics',
                description: 'See profile views, conversion and churn in one place.'
            },
            {
                key: FEATURE_KEYS.FEATURED_PLACEMENT,
                label: 'Featured placement',
                description: 'Periodic placement on the home carousel.'
            },
            {
                key: FEATURE_KEYS.UNLIMITED_BIDS,
                label: 'Unlimited bids',
                description: 'Bid on as many public posts as you want.'
            },
        ],
    },
]

/** Plan code → feature keys, the static fallback when a plan has no DB row. */
export const DEFAULT_PLAN_FEATURES: Record<string, FeatureKey[]> =
    Object.fromEntries(PLAN_BLUEPRINTS.map(plan => [plan.entitlementPlan, plan.features.map(feature => feature.key)]))

const collect = <T>(value: unknown): T[] => (value as { all?(): T[] } | null)?.all?.() ?? []

/**
 * The feature keys a user currently holds: the union of the (included) features of
 * every plan their active entitlements map to. Plans with no persisted row fall
 * back to {@link DEFAULT_PLAN_FEATURES}, so admin-granted entitlements still confer
 * capabilities without a seeded catalogue.
 */
export async function featureKeysForUser(userId?: string): Promise<Set<string>> {
    const keys = new Set<string>()
    if (!userId) return keys

    const activePlans = new Set<EntitlementPlan>(
        (await Entitlement.query().where({ userId }).get()).all()
            .filter(entitlement => Boolean(entitlement.getAttribute('active')))
            .map(entitlement => entitlement.plan),
    )
    if (activePlans.size === 0) return keys

    const plans = await Plan.query()
        .whereIn('entitlementPlan', [...activePlans])
        .where({ status: 'active' })
        .with('features')
        .get()

    const covered = new Set<EntitlementPlan>()

    for (const plan of plans) {
        covered.add(plan.entitlementPlan)
        for (const feature of collect<PlanFeature>(plan.getAttribute('features'))) {
            if (feature.included) keys.add(feature.key)
        }
    }

    for (const plan of activePlans) {
        if (covered.has(plan)) continue
        for (const key of DEFAULT_PLAN_FEATURES[plan] ?? []) keys.add(key)
    }

    return keys
}

/** 
 * Whether a user currently holds a given premium feature flag.
 * 
 * @param userId 
 * @param key 
 * @returns 
 */
export async function hasFeature(
    userId: string | undefined,
    key: FeatureKey
): Promise<boolean> {
    return (await featureKeysForUser(userId)).has(key)
}

/**
 * Upsert the default plan catalogue ({@link PLAN_BLUEPRINTS}) into the DB
 * (idempotent — plans matched by `code`, features by plan + key). Seeds the
 * data-driven plans without clobbering admin edits to other fields.
 */
export async function syncPlanCatalog(): Promise<void> {
    for (const blueprint of PLAN_BLUEPRINTS) {
        const plan = await Plan.query().firstOrCreate(
            { code: blueprint.code },
            {
                code: blueprint.code,
                name: blueprint.name,
                description: blueprint.description,
                audience: blueprint.audience,
                entitlementPlan: blueprint.entitlementPlan,
                amount: blueprint.amount,
                currency: 'NGN',
                interval: blueprint.interval,
                status: 'active',
                sortOrder: blueprint.sortOrder,
            },
        )

        let order = 0
        for (const feature of blueprint.features) {
            await PlanFeature.query().firstOrCreate(
                { planId: plan.id, key: feature.key },
                {
                    planId: plan.id,
                    key: feature.key,
                    label: feature.label,
                    description: feature.description,
                    included: true,
                    sortOrder: order,
                },
            )
            order++
        }
    }
}

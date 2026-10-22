import type { CommissionRates, PlanAudience, PlanInterval } from '@app/models/Plan'

import { Entitlement } from '@app/models/Entitlement'
import { Plan } from '@app/models/Plan'
import { PlanFeature } from '@app/models/PlanFeature'
import { PlanLimitException } from './PlanLimitException'

/**
 * Plan feature keys. A plan lists features as rows (`PlanFeature`): `included`
 * says whether the plan grants it, and `quota` caps it (a count, or a level for
 * ranked features; null = unlimited). Every role holds its default (Free) plan
 * plus any plan an active entitlement grants; the most generous row wins.
 *
 * Keys marked `enforced` in {@link FEATURE_CATALOG} are checked in code. The rest
 * describe service-level benefits (a style coordinator, conference invites…) that
 * the team delivers by hand — they're listed so plans read like the pricing page.
 */
export const FEATURE_KEYS = {
  // Enforced
  PREMIUM_CATALOGS: 'premium_catalogs',
  MEASUREMENT_PROFILES: 'measurement_profiles',
  PORTFOLIO_ITEMS: 'portfolio_items',
  LISTINGS: 'listings',
  SEARCH_PLACEMENT: 'search_placement',
  VERIFIED_BADGE: 'verified_badge',
  PREMIUM_REQUESTS: 'premium_requests',
  ANALYTICS: 'analytics',
  PROMOTED_SLOTS: 'promoted_slots',
  REDUCED_FEES: 'reduced_fees',
  // Descriptive (delivered by the team / always on)
  SEW_REQUESTS: 'sew_requests',
  BROWSE_TAILORS: 'browse_tailors',
  MEASUREMENT_CODE: 'measurement_code',
  JOB_TRACKER: 'job_tracker',
  ESCROW: 'escrow',
  MARKETPLACE_ACCESS: 'marketplace_access',
  FABRIC_STORE: 'fabric_store',
  BULK_ORDERING: 'bulk_ordering',
  VIP_HANDLING: 'vip_handling',
  STYLE_COORDINATOR: 'style_coordinator',
  DIASPORA_SERVICE: 'diaspora_service',
  EARLY_ACCESS: 'early_access',
  RECEIVE_REQUESTS: 'receive_requests',
  RATINGS: 'ratings',
  FAST_PAYOUT: 'fast_payout',
  VIP_REFERRALS: 'vip_referrals',
  BULK_JOBS: 'bulk_jobs',
  MEASUREMENT_API: 'measurement_api',
  CO_MARKETING: 'co_marketing',
  CONFERENCE: 'conference',
  SELL_PRODUCTS: 'sell_products',
} as const

export type FeatureKey = (typeof FEATURE_KEYS)[keyof typeof FEATURE_KEYS]

/** How a feature's `quota` is read: a count cap, a level (higher = better), or unused. */
export type QuotaKind = 'limit' | 'level' | null

export interface FeatureCatalogEntry {
  key: FeatureKey
  label: string
  description: string
  audience: PlanAudience | 'any'
  enforced: boolean
  quota: QuotaKind
}

/**
 * The assignable feature vocabulary, served to the admin plan editor so the
 * client never hard-codes it. `quota` explains how the editor's number is used.
 */
export const FEATURE_CATALOG: FeatureCatalogEntry[] = [
  {
    key: FEATURE_KEYS.PREMIUM_CATALOGS,
    label: 'Exclusive designer catalog',
    description: 'See and request designs from premium-only catalogs.',
    audience: 'client',
    enforced: true,
    quota: null,
  },
  {
    key: FEATURE_KEYS.MEASUREMENT_PROFILES,
    label: 'Saved measurement profiles',
    description: 'How many measurement profiles the client can keep (empty = unlimited).',
    audience: 'client',
    enforced: true,
    quota: 'limit',
  },
  {
    key: FEATURE_KEYS.PORTFOLIO_ITEMS,
    label: 'Portfolio photos',
    description: 'How many portfolio pieces the tailor can publish (empty = unlimited).',
    audience: 'tailor',
    enforced: true,
    quota: 'limit',
  },
  {
    key: FEATURE_KEYS.LISTINGS,
    label: 'Listings',
    description: 'How many designs the tailor can list (empty = unlimited).',
    audience: 'tailor',
    enforced: true,
    quota: 'limit',
  },
  {
    key: FEATURE_KEYS.SEARCH_PLACEMENT,
    label: 'Search placement',
    description:
      'Ranks the tailor above lower levels in search; level 2+ also features them on home.',
    audience: 'tailor',
    enforced: true,
    quota: 'level',
  },
  {
    key: FEATURE_KEYS.VERIFIED_BADGE,
    label: 'Plan badge on profile',
    description: 'Shows the plan badge on the tailor’s profile and cards.',
    audience: 'tailor',
    enforced: true,
    quota: null,
  },
  {
    key: FEATURE_KEYS.PREMIUM_REQUESTS,
    label: 'Premium client requests',
    description: 'Bid on sew posts limited to upgraded tailors.',
    audience: 'tailor',
    enforced: true,
    quota: null,
  },
  {
    key: FEATURE_KEYS.ANALYTICS,
    label: 'Analytics',
    description: 'Level 1: views, conversion, monthly earnings. Level 2: full suite.',
    audience: 'tailor',
    enforced: true,
    quota: 'level',
  },
  {
    key: FEATURE_KEYS.PROMOTED_SLOTS,
    label: 'Promoted listing slots',
    description: 'Listings the tailor can promote per month (empty = unlimited).',
    audience: 'tailor',
    enforced: true,
    quota: 'limit',
  },
  {
    key: FEATURE_KEYS.REDUCED_FEES,
    label: 'Seller fee waiver',
    description: 'Sellers pay no commission on this client’s marketplace orders.',
    audience: 'client',
    enforced: true,
    quota: null,
  },
  ...(
    [
      [FEATURE_KEYS.SEW_REQUESTS, 'Place unlimited sew requests', 'client'],
      [FEATURE_KEYS.BROWSE_TAILORS, 'Browse all tailor profiles and portfolios', 'client'],
      [FEATURE_KEYS.MEASUREMENT_CODE, 'Shareable measurement code', 'client'],
      [FEATURE_KEYS.JOB_TRACKER, 'Job tracker with deadline enforcement', 'any'],
      [FEATURE_KEYS.ESCROW, 'Escrow payment protection', 'any'],
      [FEATURE_KEYS.MARKETPLACE_ACCESS, 'Ready-to-wear marketplace access', 'client'],
      [FEATURE_KEYS.FABRIC_STORE, 'Fabric store access', 'client'],
      [FEATURE_KEYS.BULK_ORDERING, 'Bulk and group ordering', 'client'],
      [FEATURE_KEYS.VIP_HANDLING, 'VIP end-to-end handling', 'client'],
      [FEATURE_KEYS.STYLE_COORDINATOR, 'Dedicated style coordinator', 'client'],
      [FEATURE_KEYS.DIASPORA_SERVICE, 'Diaspora white-glove service', 'client'],
      [FEATURE_KEYS.EARLY_ACCESS, 'First access to new drops', 'client'],
      [FEATURE_KEYS.RECEIVE_REQUESTS, 'Receive and accept sew requests', 'tailor'],
      [FEATURE_KEYS.RATINGS, 'Customer ratings and reviews', 'any'],
      [FEATURE_KEYS.FAST_PAYOUT, 'Payout after client confirmation', 'any'],
      [FEATURE_KEYS.VIP_REFERRALS, 'Premium VIP referrals', 'tailor'],
      [FEATURE_KEYS.BULK_JOBS, 'Bulk job management', 'tailor'],
      [FEATURE_KEYS.MEASUREMENT_API, 'Measurement API early access', 'tailor'],
      [FEATURE_KEYS.CO_MARKETING, 'Co-marketing on Itta channels', 'tailor'],
      [FEATURE_KEYS.CONFERENCE, 'Tailors Conference invitation', 'tailor'],
      [FEATURE_KEYS.SELL_PRODUCTS, 'Sell ready-to-wear and fabric', 'seller'],
    ] as const
  ).map(([key, label, audience]) => ({
    key,
    label,
    description: 'Service benefit, delivered by the team; not enforced in the app.',
    audience,
    enforced: false,
    quota: null,
  })),
]

export interface PlanFeatureSpec {
  key: string
  label: string
  description?: string | null
  included: boolean
  quota: number | null
}

/** A plan as the app reasons about it, from a DB row or a blueprint. */
export interface PlanSpec {
  id?: string
  code: string
  name: string
  description: string | null
  audience: PlanAudience
  entitlementPlan: string
  amount: number
  annualAmount: number | null
  currency: string
  interval: PlanInterval
  billingEnabled: boolean
  isDefault: boolean
  rank: number
  commissionBps: CommissionRates | null
  status: 'active' | 'inactive'
  sortOrder: number
  features: PlanFeatureSpec[]
}

const f = (key: FeatureKey, label: string, quota: number | null = null, included = true) => ({
  key,
  label,
  included,
  quota,
})

/**
 * The default plan setup (Itta pricing structure, July 2026). A starting point,
 * not a rule: admins edit every field. `ark plans:sync --reset` re-applies it.
 * Codes `itta_plus` and `tailor_pro` predate this structure and are kept so
 * existing entitlements carry over.
 */
export const PLAN_BLUEPRINTS: PlanSpec[] = [
  {
    code: 'client_free',
    name: 'Free',
    description: 'Everything you need to get clothes made, free forever.',
    audience: 'client',
    entitlementPlan: 'client_free',
    amount: 0,
    annualAmount: null,
    currency: 'NGN',
    interval: 'monthly',
    billingEnabled: false,
    isDefault: true,
    rank: 0,
    commissionBps: null,
    status: 'active',
    sortOrder: 10,
    features: [
      f(FEATURE_KEYS.SEW_REQUESTS, 'Place unlimited sew requests'),
      f(FEATURE_KEYS.BROWSE_TAILORS, 'Browse all tailor profiles and portfolios'),
      f(FEATURE_KEYS.MEASUREMENT_PROFILES, 'AI-powered measurement capture (one-time)', 1),
      f(FEATURE_KEYS.MEASUREMENT_CODE, 'Unique shareable measurement code'),
      f(FEATURE_KEYS.JOB_TRACKER, 'Job tracker with hard stop date enforcement'),
      f(FEATURE_KEYS.ESCROW, 'Escrow payment protection on every job'),
      f(FEATURE_KEYS.MARKETPLACE_ACCESS, 'Ready-to-wear marketplace access'),
      f(FEATURE_KEYS.FABRIC_STORE, 'Fabric store access'),
      f(FEATURE_KEYS.BULK_ORDERING, 'Bulk and group ordering (aso-ebi coordinators)', null, false),
    ],
  },
  {
    code: 'itta_plus',
    name: 'Premium',
    description: 'Elevated, personalised service for serious fashion buyers.',
    audience: 'client',
    entitlementPlan: 'itta_plus',
    amount: 15_000,
    annualAmount: 150_000,
    currency: 'NGN',
    interval: 'monthly',
    billingEnabled: true,
    isDefault: false,
    rank: 1,
    commissionBps: null,
    status: 'active',
    sortOrder: 11,
    features: [
      f(FEATURE_KEYS.PREMIUM_CATALOGS, 'Access to exclusive and featured designer catalog'),
      f(FEATURE_KEYS.VIP_HANDLING, 'VIP and personalised end-to-end handling'),
      f(FEATURE_KEYS.STYLE_COORDINATOR, 'Dedicated Itta style coordinator for every job'),
      f(FEATURE_KEYS.BULK_ORDERING, 'Bulk and group ordering for aso-ebi coordinators'),
      f(FEATURE_KEYS.DIASPORA_SERVICE, 'Diaspora white-glove service'),
      f(FEATURE_KEYS.EARLY_ACCESS, 'First access to new fabric drops and ready-to-wear releases'),
      f(FEATURE_KEYS.MEASUREMENT_PROFILES, 'Extended AI measurement history'),
    ],
  },
  {
    code: 'tailor_free',
    name: 'Free',
    description: 'Always free, no card, no conditions.',
    audience: 'tailor',
    entitlementPlan: 'tailor_free',
    amount: 0,
    annualAmount: null,
    currency: 'NGN',
    interval: 'monthly',
    billingEnabled: false,
    isDefault: true,
    rank: 0,
    commissionBps: { sew_job: 1500, marketplace: 1200, fabric: 1000, rental: 1200 },
    status: 'active',
    sortOrder: 20,
    features: [
      f(FEATURE_KEYS.PORTFOLIO_ITEMS, 'Up to 10 portfolio photos', 10),
      f(FEATURE_KEYS.RECEIVE_REQUESTS, 'Receive and accept sew requests'),
      f(FEATURE_KEYS.LISTINGS, 'List up to 5 items', 5),
      f(FEATURE_KEYS.JOB_TRACKER, 'Job tracker and deadline management tools'),
      f(FEATURE_KEYS.ESCROW, 'Escrow payment system, get paid securely'),
      f(FEATURE_KEYS.RATINGS, 'Customer ratings and review system'),
      f(FEATURE_KEYS.FAST_PAYOUT, 'Payout within 48hrs of client confirmation'),
    ],
  },
  {
    code: 'tailor_plus',
    name: 'Plus',
    description: 'More reach and a lower commission on sew jobs.',
    audience: 'tailor',
    entitlementPlan: 'tailor_plus',
    amount: 4_000,
    annualAmount: 40_000,
    currency: 'NGN',
    interval: 'monthly',
    // Free during launch: admins grant it until paid billing is switched on.
    billingEnabled: false,
    isDefault: false,
    rank: 1,
    commissionBps: { sew_job: 1200, marketplace: 1200, fabric: 1000, rental: 1200 },
    status: 'active',
    sortOrder: 21,
    features: [
      f(FEATURE_KEYS.PORTFOLIO_ITEMS, 'Unlimited portfolio photos'),
      f(FEATURE_KEYS.LISTINGS, 'Unlimited listings'),
      f(FEATURE_KEYS.SEARCH_PLACEMENT, 'Higher placement in search results', 1),
      f(FEATURE_KEYS.VERIFIED_BADGE, 'Plan badge on profile'),
      f(FEATURE_KEYS.PREMIUM_REQUESTS, 'Access to Premium client requests and higher-value jobs'),
      f(FEATURE_KEYS.ANALYTICS, 'Basic analytics: views, conversion, monthly earnings', 1),
      f(FEATURE_KEYS.PROMOTED_SLOTS, '2 promoted listing slots per month', 2),
    ],
  },
  {
    code: 'tailor_pro',
    name: 'Pro',
    description: 'Top placement, full analytics and the lowest commission.',
    audience: 'tailor',
    entitlementPlan: 'tailor_pro',
    amount: 10_000,
    annualAmount: 100_000,
    currency: 'NGN',
    interval: 'monthly',
    billingEnabled: false,
    isDefault: false,
    rank: 2,
    commissionBps: { sew_job: 1000, marketplace: 1200, fabric: 1000, rental: 1200 },
    status: 'active',
    sortOrder: 22,
    features: [
      f(FEATURE_KEYS.PORTFOLIO_ITEMS, 'Unlimited portfolio photos'),
      f(FEATURE_KEYS.LISTINGS, 'Unlimited listings'),
      f(FEATURE_KEYS.SEARCH_PLACEMENT, 'Top placement in search results and homepage', 2),
      f(FEATURE_KEYS.VERIFIED_BADGE, 'Plan badge on profile'),
      f(FEATURE_KEYS.PREMIUM_REQUESTS, 'Access to all client tiers'),
      f(FEATURE_KEYS.ANALYTICS, 'Full analytics suite', 2),
      f(FEATURE_KEYS.PROMOTED_SLOTS, 'Unlimited promoted listing slots'),
      f(FEATURE_KEYS.VIP_REFERRALS, 'Premium VIP referrals'),
      f(FEATURE_KEYS.BULK_JOBS, 'Bulk job management with team tracking'),
      f(FEATURE_KEYS.MEASUREMENT_API, 'Early access to the Measurement API'),
      f(FEATURE_KEYS.CO_MARKETING, 'Co-marketing on Itta social and diaspora campaigns'),
      f(FEATURE_KEYS.CONFERENCE, 'Invitation to the annual Tailors Conference'),
    ],
  },
  {
    code: 'seller_free',
    name: 'Free',
    description: 'Sell ready-to-wear and fabric with no monthly fee.',
    audience: 'seller',
    entitlementPlan: 'seller_free',
    amount: 0,
    annualAmount: null,
    currency: 'NGN',
    interval: 'monthly',
    billingEnabled: false,
    isDefault: true,
    rank: 0,
    commissionBps: { marketplace: 1200, fabric: 1000, rental: 1200 },
    status: 'active',
    sortOrder: 30,
    features: [
      f(FEATURE_KEYS.SELL_PRODUCTS, 'List ready-to-wear and fabric'),
      f(FEATURE_KEYS.ESCROW, 'Escrow payment protection'),
      f(FEATURE_KEYS.FAST_PAYOUT, 'Payouts to your bank after delivery'),
    ],
  },
]

// ─── Catalog (DB, cached) ────────────────────────────────────────────────────

const CACHE_TTL_MS = 30_000
let cache: { at: number; plans: PlanSpec[] } | null = null

const collect = <T>(value: unknown): T[] => (value as { all?(): T[] } | null)?.all?.() ?? []

function specFromRow(plan: Plan): PlanSpec {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description ?? null,
    audience: plan.audience,
    entitlementPlan: plan.entitlementPlan,
    amount: Number(plan.amount ?? 0),
    annualAmount: plan.annualAmount == null ? null : Number(plan.annualAmount),
    currency: plan.currency,
    interval: plan.interval,
    billingEnabled: Boolean(plan.billingEnabled),
    isDefault: Boolean(plan.isDefault),
    rank: Number(plan.rank ?? 0),
    commissionBps: (plan.commissionBps as CommissionRates | null) ?? null,
    status: plan.status,
    sortOrder: Number(plan.sortOrder ?? 0),
    features: collect<PlanFeature>(plan.getAttribute('features')).map((feature) => ({
      key: feature.key,
      label: feature.label,
      description: feature.description ?? null,
      included: Boolean(feature.included),
      quota: feature.quota == null ? null : Number(feature.quota),
    })),
  }
}

/**
 * Every active plan. Read from the DB (cached briefly); an audience with no
 * default plan in the DB falls back to the blueprint's, so limits and commission
 * still resolve before `plans:sync` has run.
 */
export async function planCatalog(): Promise<PlanSpec[]> {
  if (cache && Date.now() - cache.at < CACHE_TTL_MS) return cache.plans

  const rows = await Plan.query()
    .where({ status: 'active' })
    .with('features')
    .orderBy({ sortOrder: 'asc' })
    .get()
  const plans = rows.all().map(specFromRow)

  for (const blueprint of PLAN_BLUEPRINTS.filter((plan) => plan.isDefault)) {
    if (!plans.some((plan) => plan.isDefault && plan.audience === blueprint.audience)) {
      plans.push(blueprint)
    }
  }

  cache = { at: Date.now(), plans }

  return plans
}

/** The last-loaded catalog (or the blueprints), for synchronous serializers. */
export function cachedPlanCatalog(): PlanSpec[] {
  return cache?.plans ?? PLAN_BLUEPRINTS
}

/** Mark the cached catalog stale after an admin edit (kept until reloaded). */
export function invalidatePlanCatalog(): void {
  if (cache) cache.at = 0
}

// ─── Resolution ──────────────────────────────────────────────────────────────

async function activeEntitlementPlans(userId: string): Promise<Set<string>> {
  return new Set(
    (await Entitlement.query().where({ userId }).get())
      .all()
      .filter((entitlement) => Boolean(entitlement.getAttribute('active')))
      .map((entitlement) => entitlement.plan),
  )
}

/**
 * The plans a user holds for an audience: its default (Free) plan plus any plan
 * an active entitlement grants. Without an audience, every audience's default
 * plan is included alongside the entitled ones.
 */
export async function heldPlans(
  userId: string | undefined,
  audience?: PlanAudience,
): Promise<PlanSpec[]> {
  const catalog = (await planCatalog()).filter((plan) => !audience || plan.audience === audience)
  const defaults = catalog.filter((plan) => plan.isDefault)

  if (!userId) return defaults

  const entitled = await activeEntitlementPlans(userId)

  return [
    ...defaults,
    ...catalog.filter((plan) => !plan.isDefault && entitled.has(plan.entitlementPlan)),
  ]
}

/** The highest-ranked plan a user holds for an audience (their Free plan if none). */
export async function effectivePlan(
  userId: string | undefined,
  audience: PlanAudience,
): Promise<PlanSpec | null> {
  const plans = await heldPlans(userId, audience)

  return plans.reduce<PlanSpec | null>(
    (best, plan) => (!best || plan.rank > best.rank ? plan : best),
    null,
  )
}

export interface Allowance {
  included: boolean
  /** Cap or level; null = unlimited (only meaningful when included). */
  quota: number | null
}

/** Combine feature rows across held plans: included anywhere; null quota beats any number. */
export function allowanceFrom(plans: PlanSpec[], key: string): Allowance {
  const rows = plans.flatMap((plan) =>
    plan.features.filter((feature) => feature.key === key && feature.included),
  )

  if (!rows.length) return { included: false, quota: 0 }

  if (rows.some((row) => row.quota == null)) return { included: true, quota: null }

  return { included: true, quota: Math.max(...rows.map((row) => Number(row.quota))) }
}

/** What a user's plans allow for one feature. */
export async function featureAllowance(
  userId: string | undefined,
  key: FeatureKey,
  audience?: PlanAudience,
): Promise<Allowance> {
  return allowanceFrom(await heldPlans(userId, audience), key)
}

/** Whether a user currently holds a feature (on any plan, or for one audience). */
export async function hasFeature(
  userId: string | undefined,
  key: FeatureKey,
  audience?: PlanAudience,
): Promise<boolean> {
  return (await featureAllowance(userId, key, audience)).included
}

/** A feature's level (0 when not held, Infinity when unlimited). */
export async function featureLevel(
  userId: string | undefined,
  key: FeatureKey,
  audience?: PlanAudience,
): Promise<number> {
  const allowance = await featureAllowance(userId, key, audience)

  if (!allowance.included) return 0

  return allowance.quota ?? Number.POSITIVE_INFINITY
}

/**
 * Refuse a create that would exceed a plan limit. `used` is the current count;
 * the message names the cap so the client can prompt an upgrade.
 */
export async function assertWithinQuota(
  userId: string,
  key: FeatureKey,
  audience: PlanAudience,
  used: number,
  noun: string,
): Promise<void> {
  const allowance = await featureAllowance(userId, key, audience)

  if (allowance.included && allowance.quota == null) return

  const cap = allowance.included ? Number(allowance.quota) : 0

  if (used >= cap) {
    throw new PlanLimitException(
      cap > 0
        ? `Your plan allows up to ${cap} ${noun}. Upgrade your plan to add more.`
        : `Your plan doesn’t include ${noun}. Upgrade your plan to add them.`,
      key,
      cap,
    )
  }
}

// ─── Seeding ─────────────────────────────────────────────────────────────────

/**
 * Write the default plans ({@link PLAN_BLUEPRINTS}) to the DB. By default only
 * missing plans and missing feature rows are added, so admin edits survive.
 * `reset` overwrites the blueprint plans' fields and feature lists with the
 * defaults (use once when adopting a new pricing structure).
 */
export async function syncPlanCatalog(options: { reset?: boolean } = {}): Promise<void> {
  for (const blueprint of PLAN_BLUEPRINTS) {
    const fields = {
      code: blueprint.code,
      name: blueprint.name,
      description: blueprint.description,
      audience: blueprint.audience,
      entitlementPlan: blueprint.entitlementPlan,
      amount: blueprint.amount,
      annualAmount: blueprint.annualAmount,
      currency: blueprint.currency,
      interval: blueprint.interval,
      billingEnabled: blueprint.billingEnabled,
      isDefault: blueprint.isDefault,
      rank: blueprint.rank,
      commissionBps: blueprint.commissionBps,
      status: blueprint.status,
      sortOrder: blueprint.sortOrder,
    }
    const existing = await Plan.query().where({ code: blueprint.code }).first()
    const plan = existing ?? (await new Plan().fill(fields).save())

    if (existing && options.reset) {
      await existing.fill(fields).save()
      await PlanFeature.query().where({ planId: existing.id }).delete()
    }

    let order = 0

    for (const feature of blueprint.features) {
      await PlanFeature.query().firstOrCreate(
        { planId: plan.id, key: feature.key },
        {
          planId: plan.id,
          key: feature.key,
          label: feature.label,
          description: feature.description ?? null,
          included: feature.included,
          quota: feature.quota,
          sortOrder: order,
        },
      )
      order++
    }
  }

  invalidatePlanCatalog()
}

// ─── Serializer helpers (sync, from the cached catalog) ─────────────────────

interface EntitlementLike {
  plan?: string
  active?: boolean
  getAttribute?: (key: string) => unknown
}

const entitlementCodes = (entitlements: EntitlementLike[]): Set<string> =>
  new Set(
    entitlements
      .filter((item) => Boolean(item.getAttribute?.('active') ?? item.active))
      .map((item) => String(item.getAttribute?.('plan') ?? item.plan)),
  )

/**
 * The highest-ranked paid (non-default) plan among loaded entitlements, for an
 * audience — for resources that already eager-load `user.entitlements`.
 */
export function paidPlanFromEntitlements(
  entitlements: EntitlementLike[],
  audience: PlanAudience,
): PlanSpec | null {
  const codes = entitlementCodes(entitlements)

  return cachedPlanCatalog()
    .filter((plan) => plan.audience === audience && !plan.isDefault)
    .filter((plan) => codes.has(plan.entitlementPlan))
    .reduce<PlanSpec | null>((best, plan) => (!best || plan.rank > best.rank ? plan : best), null)
}

/** Public plan summary for a profile: the paid plan, and whether it shows a badge. */
export function planSummaryFromEntitlements(
  entitlements: EntitlementLike[],
  audience: PlanAudience,
): { code: string; name: string; rank: number; badge: boolean } | null {
  const plan = paidPlanFromEntitlements(entitlements, audience)

  if (!plan) return null

  return {
    code: plan.code,
    name: plan.name,
    rank: plan.rank,
    badge: plan.features.some(
      (feature) => feature.key === FEATURE_KEYS.VERIFIED_BADGE && feature.included,
    ),
  }
}

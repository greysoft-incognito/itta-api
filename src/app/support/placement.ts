import { FEATURE_KEYS, planCatalog } from './features'

import { sqlLiteral } from './engagement'

/** The level given to an unlimited (empty quota) search placement. */
const TOP_LEVEL = 99

/**
 * SQL for a provider's search-placement level (`search_placement` feature): the
 * highest level among their active entitlements' plans, floored at the default
 * plan's level. `table.column` is the provider's user id. Used to rank upgraded
 * tailors above others in discovery.
 */
export async function placementLevelSql(table: string, userIdColumn = 'user_id'): Promise<string> {
  const plans = (await planCatalog()).filter((plan) => plan.audience === 'tailor')
  const levelOf = (features: { key: string; included: boolean; quota: number | null }[]) => {
    const row = features.find((f) => f.key === FEATURE_KEYS.SEARCH_PLACEMENT && f.included)

    return row ? (row.quota ?? TOP_LEVEL) : 0
  }
  const base = Math.max(0, ...plans.filter((p) => p.isDefault).map((p) => levelOf(p.features)))
  const cases = plans
    .filter((plan) => !plan.isDefault && levelOf(plan.features) > 0)
    .map((plan) => `when '${sqlLiteral(plan.entitlementPlan)}' then ${levelOf(plan.features)}`)

  if (!cases.length) return `${base}`

  return `greatest(${base}, coalesce((select max(case "entitlements"."plan" ${cases.join(' ')} else 0 end)
    from "entitlements"
    where "entitlements"."user_id" = "${table}"."${userIdColumn}"
      and "entitlements"."status" = 'active'
      and "entitlements"."revoked_at" is null
      and ("entitlements"."expires_at" is null or "entitlements"."expires_at" > now())), 0))`
}

/** SQL: 1 when the row has a promotion running now, else 0. */
export function promotedSql(table: string, morphType: string): string {
  return `(case when exists (select 1 from "promotions"
    where "promotions"."promotable_type" = '${sqlLiteral(morphType)}'
      and "promotions"."promotable_id" = "${table}"."id"
      and "promotions"."starts_at" <= now() and "promotions"."ends_at" > now()) then 1 else 0 end)`
}

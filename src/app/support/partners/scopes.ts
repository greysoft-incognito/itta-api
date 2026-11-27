/**
 * What a partner may read about a linked user. `sizes` is derived sizing only;
 * `measurements` is the raw body values and is always an explicit opt-in.
 */
export const PARTNER_SCOPES = ['sizes', 'measurements'] as const

export type PartnerScope = (typeof PARTNER_SCOPES)[number]

export function isPartnerScope(value: unknown): value is PartnerScope {
  return PARTNER_SCOPES.includes(value as PartnerScope)
}

/** Keep the recognised scopes of a list, deduplicated, in catalog order. */
export function normaliseScopes(input: unknown): PartnerScope[] {
  const list = Array.isArray(input) ? input : []

  return PARTNER_SCOPES.filter((scope) => list.includes(scope))
}

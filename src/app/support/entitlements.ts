import { Entitlement, EntitlementPlan } from '@app/models/Entitlement'

/**
 * Whether a user holds an active entitlement for the given plan. `active` is the
 * Entitlement model's computed flag (status active, not revoked, not expired).
 */
export async function hasActiveEntitlement (userId: string | undefined, plan: EntitlementPlan): Promise<boolean> {
    if (!userId) return false

    const entitlements = await Entitlement.query().where({ userId, plan }).get()

    return entitlements.all().some(entitlement => Boolean(entitlement.getAttribute('active')))
}

export const hasPlus = (userId?: string): Promise<boolean> => hasActiveEntitlement(userId, 'itta_plus')
export const hasPro = (userId?: string): Promise<boolean> => hasActiveEntitlement(userId, 'creator_pro')

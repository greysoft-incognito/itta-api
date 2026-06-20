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

/** The audience a plan applies to (Plus → client, Pro → creator). */
export function planAudience (plan: EntitlementPlan): 'client' | 'creator' {
    return plan === 'creator_pro' ? 'creator' : 'client'
}

interface GrantOptions {
    expiresAt?: string | null
    source?: 'admin' | 'billing' | 'promotion'
}

/**
 * Grant a plan to a user, idempotently — if an active entitlement for the plan
 * already exists, it's returned unchanged rather than stacking a duplicate.
 */
export async function grantEntitlement (userId: string, plan: EntitlementPlan, options: GrantOptions = {}): Promise<Entitlement> {
    const existing = (await Entitlement.query().where({ userId, plan }).get()).all()
        .find(entitlement => Boolean(entitlement.getAttribute('active')))
    if (existing) return existing

    return new Entitlement().fill({
        userId,
        plan,
        audience: planAudience(plan),
        status: 'active',
        source: options.source ?? 'admin',
        activatedAt: new Date(),
        expiresAt: options.expiresAt ?? null,
        revokedAt: null,
    }).save()
}

/** Revoke every active entitlement for a plan. Returns how many were revoked. */
export async function revokeEntitlement (userId: string, plan: EntitlementPlan): Promise<number> {
    const active = (await Entitlement.query().where({ userId, plan }).get()).all()
        .filter(entitlement => Boolean(entitlement.getAttribute('active')))
    // `active` is a computed select (global scope), not a writable column — setting
    // status/revokedAt makes the next read resolve `active` to false.
    for (const entitlement of active) {
        await entitlement.fill({ status: 'revoked', revokedAt: new Date() }).save()
    }

    return active.length
}

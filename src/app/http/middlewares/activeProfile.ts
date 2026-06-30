import type { NextFunction, Request, Response } from 'express'

import { ClientProfile } from '@app/models/ClientProfile'
import { SellerProfile } from '@app/models/SellerProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import type { UserRole } from 'src/app/support/roles'
import { MANAGED_PROFILE_TYPES, activeGrantForProfile } from 'src/app/support/profile-managers'
import type { ProfileManagerScope } from '@app/models/ProfileManager'

/**
 * The active session profile is carried per request by this header (a profile id),
 * not by server-mutated `user.role` (Phase 15A). This lets one user act as
 * different profiles on different devices at the same time.
 */
export const ACTIVE_PROFILE_HEADER = 'x-itta-profile'

// Each self-serve profile type, the role it confers, and its model. Order is the
// lookup order when resolving a header profile id to its owner.
const PROFILE_SOURCES: { role: UserRole, model: typeof ClientProfile | typeof TailorProfile | typeof SellerProfile }[] = [
    { role: 'tailor', model: TailorProfile },
    { role: 'seller', model: SellerProfile },
    { role: 'client', model: ClientProfile },
]

/** The header-declared profile id for this request, or null. */
export function activeProfileId (req: Request): string | null {
    const raw = req.header(ACTIVE_PROFILE_HEADER)

    return raw && raw.trim() ? raw.trim() : null
}

/**
 * Resolve the active session profile from the `X-Itta-Profile` header and reflect
 * it onto the request for the rest of the chain:
 *   - `req.user.role` is set (in-memory only — never persisted) to the profile's
 *     role, so `requireRole` and every `user.role` read honour the active session.
 *   - `req.activeProfileId` / `req.activeProfileRole` are stashed for controllers
 *     that need to scope to the exact profile (a curator's many tailor profiles).
 *
 * The header is honoured when it names a profile the authenticated user **owns**,
 * or (Phase 15D) a profile **granted** to them via `profile_managers` — a curator
 * managing another user's profile. Owned profiles carry no scope restriction;
 * managed ones stash the grant's `scope` (and that they're managed) so payout-class
 * actions can be gated. An absent/unknown/non-permitted id falls back to the user's
 * default `role` (no error), so clients that don't send the header are unaffected.
 */
export async function resolveActiveProfile (req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
        const user = req.user as (Request['user'] & { id?: string }) | undefined
        const id = activeProfileId(req)
        if (!user || !id) return next()

        // 1) A profile the user owns outright (their own `user_id`).
        for (const source of PROFILE_SOURCES) {
            const profile = await source.model.query().where({ id, userId: user.id }).first()
            if (!profile) continue

            applyActiveProfile(req, user, source.role, profile.id, { managed: false })

            return next()
        }

        // 2) A profile granted to the user as a curator (managed, not owned).
        const grant = await activeGrantForProfile(user.id, id)
        if (grant) {
            const meta = MANAGED_PROFILE_TYPES[grant.profileType]
            const profile = meta ? await meta.model.query().where({ id }).first() : null
            if (meta && profile) {
                applyActiveProfile(req, user, meta.role, profile.id, {
                    managed: true,
                    scope: grant.scope ?? [],
                    ownerId: profile.getAttribute('userId') as string,
                })
            }
        }

        return next()
    } catch (error) {
        return next(error as Error)
    }
}

/** Reflect the resolved active profile onto the request for the rest of the chain. */
function applyActiveProfile (
    req: Request,
    user: NonNullable<Request['user']>,
    role: UserRole,
    profileId: string,
    extra: { managed: boolean, scope?: ProfileManagerScope[], ownerId?: string },
): void {
    const u = user as { setAttribute?: (k: string, v: unknown) => void, role?: UserRole }
    if (typeof u.setAttribute === 'function') u.setAttribute('role', role)
    else u.role = role

    const r = req as Request & {
        activeProfileId?: string
        activeProfileRole?: UserRole
        activeProfileManaged?: boolean
        activeProfileScope?: ProfileManagerScope[]
        activeProfileOwnerId?: string
    }
    r.activeProfileId = profileId
    r.activeProfileRole = role
    r.activeProfileManaged = extra.managed
    r.activeProfileScope = extra.scope ?? []
    r.activeProfileOwnerId = extra.ownerId ?? user.id
}

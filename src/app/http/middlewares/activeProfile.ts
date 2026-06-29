import type { NextFunction, Request, Response } from 'express'

import { ClientProfile } from '@app/models/ClientProfile'
import { SellerProfile } from '@app/models/SellerProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import type { UserRole } from 'src/app/support/roles'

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
 * The header is honoured only when it names a profile the authenticated user owns;
 * an absent, unknown, or non-owned id falls back to the user's default `role`
 * (no error), so existing clients that don't send the header are unaffected.
 */
export async function resolveActiveProfile (req: Request, _res: Response, next: NextFunction): Promise<void> {
    try {
        const user = req.user as (Request['user'] & { id?: string }) | undefined
        const id = activeProfileId(req)
        if (!user || !id) return next()

        for (const source of PROFILE_SOURCES) {
            const profile = await source.model.query().where({ id, userId: user.id }).first()
            if (!profile) continue

            const u = user as { setAttribute?: (k: string, v: unknown) => void, role?: UserRole }
            if (typeof u.setAttribute === 'function') u.setAttribute('role', source.role)
            else u.role = source.role
            ;(req as Request & { activeProfileId?: string, activeProfileRole?: UserRole }).activeProfileId = profile.id
            ;(req as Request & { activeProfileId?: string, activeProfileRole?: UserRole }).activeProfileRole = source.role
            break
        }

        return next()
    } catch (error) {
        return next(error as Error)
    }
}

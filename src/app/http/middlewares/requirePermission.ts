import type { NextFunction, Request, Response } from 'express'

import { RequestException } from '@arkstack/common'
import { can } from 'src/app/support/permissions'

/**
 * Allow the request only when the authenticated user holds `permission` (via a
 * role or an individual grant, with per-user deny overriding the role). Replaces
 * the blanket `requireRole('admin')` on admin routes.
 */
export const requirePermission = (permission: string) => {
    return async (req: Request, _res: Response, next: NextFunction) => {
        if (!req.user) return next(new RequestException('Unauthenticated', 401))

        try {
            if (await can(req.user, permission)) {
                // Stash the granting permission so the audit log can record it.
                ;(req as Request & { adminPermission?: string }).adminPermission = permission

                return next()
            }
            next(new RequestException('You do not have permission for this action', 403))
        } catch (error) {
            next(error as Error)
        }
    }
}

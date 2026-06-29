import type { NextFunction, Request, Response } from 'express'

import { auth as baseAuth } from '@arkstack/driver-express/middlewares'
import { resolveActiveProfile } from './activeProfile'

/**
 * Project auth middleware: authenticate (sets `req.user`), then resolve the active
 * session profile from the `X-Itta-Profile` header (Phase 15A). Use this instead of
 * the bare package `auth` everywhere a route needs an authenticated user, so the
 * active profile is honoured uniformly.
 */
export function auth (req: Request, res: Response, next: NextFunction): void {
    baseAuth(req, res, (err?: unknown) => {
        if (err) return next(err as Error)

        return resolveActiveProfile(req, res, next)
    })
}

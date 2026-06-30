import type { NextFunction, Request, Response } from 'express'

import { RequestException } from '@arkstack/common'

/**
 * Gate a route to curators (Phase 15). Curator status is the User-level
 * `curation_code` (surfaced as the derived `isCurator`), independent of the active
 * profile/role — a curator curates regardless of which profile they're acting as.
 */
export const requireCurator = (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new RequestException('Unauthenticated', 401))

    const isCurator = Boolean(
        (req.user as { getAttribute?: (k: string) => unknown }).getAttribute?.('isCurator'),
    )
    if (!isCurator) return next(new RequestException('A curator account is required', 403))

    next()
}

import type { NextFunction, Request, Response } from 'express'

import { RequestException } from '@arkstack/common'

const LOCAL = new Set(['localhost', '127.0.0.1', '::1'])

/**
 * Gate the admin surface to localhost or a configured `ADMIN_HOST` subdomain.
 * Any other host gets a 404 — not a 403 — so the surface isn't discoverable from
 * the public app. Applied before the permission check (host first, then ability).
 */
export const adminHost = () => {
    return (req: Request, _res: Response, next: NextFunction) => {
        const host = String(req.headers.host ?? '').split(':')[0].toLowerCase()

        const configured = process.env.ADMIN_HOST?.toLowerCase()

        if (LOCAL.has(host) || (configured && host === configured)) return next()

        next(new RequestException('Not found', 404))
    }
}

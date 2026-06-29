import { auth } from '@arkstack/driver-express/middlewares'
import { resolveActiveProfile } from './activeProfile'

export const optionalAuth = (req: any, res: any, next: any) => {
    const authorization = Array.isArray(req.headers.authorization)
        ? req.headers.authorization[0]
        : req.headers.authorization

    if (!authorization?.startsWith('Bearer ')) return next()

    // Authenticate, then honour the active-profile header (Phase 15A).
    return auth(req, res, (err?: unknown) => {
        if (err) return next(err)

        return resolveActiveProfile(req, res, next)
    })
}

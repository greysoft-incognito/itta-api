import { auth } from '@arkstack/driver-express/middlewares'

export const optionalAuth = (req: any, res: any, next: any) => {
    const authorization = Array.isArray(req.headers.authorization)
        ? req.headers.authorization[0]
        : req.headers.authorization

    if (!authorization?.startsWith('Bearer ')) return next()

    return auth(req, res, next)
}

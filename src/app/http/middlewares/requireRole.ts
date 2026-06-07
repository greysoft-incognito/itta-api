import type { NextFunction, Request, Response } from 'express'

import { RequestException } from '@arkstack/common'
import { userRole, type UserRole } from 'src/app/support/roles'

export const requireRole = (...roles: UserRole[]) => {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.user) return next(new RequestException('Unauthenticated', 401))

    if (!roles.includes(userRole(req.user.role))) {
      return next(new RequestException('You are not allowed to perform this action', 403))
    }

    next()
  }
}

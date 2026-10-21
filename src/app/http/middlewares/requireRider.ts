import type { NextFunction, Request, Response } from 'express'

import { Rider } from '@app/models/Rider'
import { RequestException } from '@arkstack/common'

/**
 * Gate a route to Itta riders (§8.z).
 *
 * Rider is deliberately NOT a `UserRole`. Riders are admin-provisioned and never
 * self-register, so — exactly like `curator` — the capability is a User-level row
 * (`riders.user_id`) rather than a self-serve profile in the role enum. That keeps
 * the multi-account cardinality model intact (a rider may also hold a client
 * profile) and avoids widening the `UserRole` Postgres enum for an actor that
 * never participates in profile switching.
 *
 * Resolves the rider onto `req.rider` for the rest of the chain.
 */
export const requireRider = async (req: Request, _res: Response, next: NextFunction) => {
  if (!req.user) return next(new RequestException('Unauthenticated', 401))

  const rider = await Rider.query().where({ userId: req.user.id }).first()

  if (!rider) return next(new RequestException('A rider account is required', 403))

  // A deactivated rider keeps their history but works no runs.
  if (!rider.active) return next(new RequestException('This rider account is not active', 403))

  ;(req as { rider?: Rider }).rider = rider

  next()
}

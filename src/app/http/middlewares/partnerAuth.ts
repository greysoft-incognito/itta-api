import type { NextFunction, Request, Response } from 'express'

import { MeasurementGrant } from '@app/models/MeasurementGrant'
import { PartnerClient } from '@app/models/PartnerClient'
import type { PartnerScope } from 'src/app/support/partners/scopes'
import { RequestException } from '@arkstack/common'

/**
 * Authenticate a partner server by HTTP Basic `clientId:secret` and resolve it
 * onto `req.partnerClient`. Suspended partners are refused.
 */
export const partnerClient = async (req: Request, _res: Response, next: NextFunction) => {
  try {
    const [scheme, encoded] = String(req.headers.authorization ?? '').split(' ')
    const [clientId, ...rest] =
      scheme?.toLowerCase() === 'basic' && encoded
        ? Buffer.from(encoded, 'base64').toString('utf8').split(':')
        : []
    const partner =
      clientId && rest.length ? await PartnerClient.authenticate(clientId, rest.join(':')) : null

    if (!partner) return next(new RequestException('Invalid partner credentials', 401))

    if (!partner.isActive()) return next(new RequestException('This partner is suspended', 403))

    req.partnerClient = partner

    next()
  } catch (error) {
    next(error as Error)
  }
}

/**
 * Resolve the user grant named by the `X-Itta-Grant` header onto
 * `req.measurementGrant`. The grant must belong to the calling partner, be live,
 * and hold `scope` when one is given. Runs after {@link partnerClient}.
 */
export const partnerGrant = (scope?: PartnerScope) => {
  return async (req: Request, _res: Response, next: NextFunction) => {
    try {
      const token = String(req.headers['x-itta-grant'] ?? '')
      const grant = token ? await MeasurementGrant.findActiveByToken(token) : null

      if (!grant || grant.partnerClientId !== req.partnerClient?.id) {
        return next(new RequestException('This user is not linked to your account', 401))
      }

      if (scope && !grant.allows(scope)) {
        return next(new RequestException(`The user has not shared ${scope} with you`, 403))
      }

      req.measurementGrant = grant

      next()
    } catch (error) {
      next(error as Error)
    }
  }
}

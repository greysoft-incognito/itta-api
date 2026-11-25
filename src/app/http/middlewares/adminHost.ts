import type { NextFunction, Request, Response } from 'express'

import { RequestException } from '@arkstack/common'

const LOCAL = new Set(['localhost', '127.0.0.1', '::1'])

const hostname = (value?: string) => {
  if (!value) return undefined

  try {
    return new URL(value).hostname.toLowerCase()
  } catch {
    return undefined
  }
}

/**
 * Gate the admin surface to a configured `ADMIN_HOST` (and localhost outside
 * production, for local development and tests).
 *
 * In production the SPA and API can live on different hosts, so browser requests
 * must be checked against their Origin rather than the API request's Host header.
 * Requests without an Origin (tests/server-to-server) retain the direct-host check.
 * Any other host gets a 404 so the surface isn't discoverable from the public app.
 *
 * Localhost is refused in production: the Origin header is client-supplied, so
 * accepting `localhost` there would let any caller past the gate.
 */
export const adminHost = () => {
  return (req: Request, _res: Response, next: NextFunction) => {
    const configured = process.env.ADMIN_HOST?.toLowerCase()
    const originHost = hostname(req.get('origin'))
    const requestHost = String(req.headers.host ?? '')
      .split(':')[0]
      .toLowerCase()
    const candidate = originHost ?? requestHost
    const allowLocal = process.env.NODE_ENV !== 'production'

    if ((allowLocal && LOCAL.has(candidate)) || (configured && candidate === configured)) {
      return next()
    }

    next(new RequestException('Not found', 404))
  }
}

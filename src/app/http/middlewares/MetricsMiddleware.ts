import type { NextFunction, Request, Response } from 'express'

import { recordRequest } from '@app/support/metrics'

/**
 * Records each request's method/status/latency for the Prometheus `/metrics`
 * endpoint. Timing is taken on `finish` so it reflects the full response. The
 * scrape endpoint itself is skipped to avoid self-counting.
 */
export class MetricsMiddleware {
    handle (req: Request, res: Response, next: NextFunction): void {
        if (req.path === '/metrics' || req.path === '/api/metrics') return next()

        const start = process.hrtime.bigint()
        res.on('finish', () => {
            const seconds = Number(process.hrtime.bigint() - start) / 1e9
            recordRequest(req.method, res.statusCode, seconds)
        })
        next()
    }
}

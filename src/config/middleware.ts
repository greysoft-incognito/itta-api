import { RequestScope } from 'src/app/http/RequestScope'
import { runWithCtx } from 'resora'
import { runWithValidatorContext } from 'kanun'
import { planCatalog } from 'src/app/support/features'
import express, { Express } from 'express'
import { formdata, requestLogger } from '@arkstack/driver-express/middlewares'

import { MetricsMiddleware } from 'src/app/http/middlewares/MetricsMiddleware'
import { MiddlewareConfig } from '@arkstack/driver-express/types'
import { RequestContext } from 'src/app/http/middlewares/RequestContext'
import cors from 'cors'
import corsConfig from './cors'
import { useExpressUploadContext } from '@kanun-hq/plugin-file'

const config = (_app: Express): MiddlewareConfig => {
  const cConf = corsConfig()

  return {
    global: [
      RequestContext,
      MetricsMiddleware,
      requestLogger(),
      // Parse application/json
      express.json({
        verify: (req, _res, buffer) => {
          req.rawBody = Buffer.from(buffer)
        },
      }),
      // Parse application/x-www-form-urlencoded (for non-multipart forms)
      express.urlencoded({ extended: true }),
      (req, res, next) => {
        const bypass =
          req.headers.origin?.includes('192.168') ||
          req.headers.origin?.includes('127.0.0.1') ||
          req.headers.origin?.includes('localhost')

        return cors({
          credentials: true,
          origin: cConf.allowed_origins.length > 0 && !bypass ? cConf.allowed_origins : true,
        })(req, res, next)
      },
      formdata.any(),
    ],
    before: [
      (req, res, next) => {
        const response = res as typeof res & {
          sent?: boolean
          __resoraStatus?: number
        }
        let resoraStatus: number | undefined

        Object.defineProperty(response, '__resoraStatus', {
          configurable: true,
          get: () => resoraStatus,
          set: (status: number) => {
            resoraStatus = status
            response.sent = true
          },
        })

        // Each request gets its own resource, validator and controller context so
        // overlapping requests never read or answer through each other's state.
        RequestScope.run(() =>
          runWithCtx({ req, res }, () =>
            runWithValidatorContext({}, () => {
              useExpressUploadContext(req as never)
              next()
            }),
          ),
        )
      },
      // Keep the plan catalog warm for synchronous serializers (no query while fresh).
      (_req, _res, next) => {
        planCatalog()
          .catch(() => undefined)
          .finally(() => next())
      },
    ],
    after: [],
  }
}

export default config

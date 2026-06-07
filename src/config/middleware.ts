import { GenericResource, Resource, ResourceCollection } from 'resora'
import express, { Express } from 'express'
import { formdata, requestLogger } from '@arkstack/driver-express/middlewares'

import { RequestException } from '@arkstack/common'
import { MiddlewareConfig } from 'src/types/config'
import cors from 'cors'
import { requestContext } from 'src/app/http/middlewares/requestContext'
import { useExpressUploadContext } from '@kanun-hq/plugin-file'

const config = (_app: Express): MiddlewareConfig => {
  const allowedOrigins = env('CORS_ALLOWED_ORIGINS', 'http://localhost:5173')
    .split(',')
    .map((origin: string) => origin.trim())
    .filter(Boolean)

  return {
    global: [
      requestContext,
      requestLogger(),
      // Parse application/json
      express.json(),
      // Parse application/x-www-form-urlencoded (for non-multipart forms)
      express.urlencoded({ extended: true }),
      cors({
        credentials: true,
        origin: (origin, callback) => {
          if (!origin || allowedOrigins.includes(origin)) return callback(null, true)

          callback(new RequestException('Origin is not allowed by CORS', 403))
        },
      }),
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

        Resource.setCtx({ req, res })
        GenericResource.setCtx({ req, res })
        ResourceCollection.setCtx({ res, req })
        useExpressUploadContext(req as never)
        next()
      }
    ],
    after: [],
  }
}

export default config

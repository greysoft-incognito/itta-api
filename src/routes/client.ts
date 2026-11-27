import ClientProfileController from 'src/app/http/controllers/social/ClientProfileController'
import MeasurementController from 'src/app/http/controllers/users/MeasurementController'
import MeasurementLinkController from 'src/app/http/controllers/users/MeasurementLinkController'
import MeasurementReleaseController from 'src/app/http/controllers/work/MeasurementReleaseController'
import { Router } from '@arkstack/driver-express'
import { auth } from 'src/app/http/middlewares/auth'
import { limiter } from '@arkstack/driver-express/middlewares'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const client = [auth, requireRole('client')]

Router.apiResource('/clients', ClientProfileController, {
  only: ['show', 'index'],
  middlewares: { index: optionalAuth, show: optionalAuth },
})

Router.middleware(client, () => {
  // §8.aa: the bounded audience the promise implies, made inspectable. Static
  // path, so it precedes the `/measurements/:measurement` apiResource routes.
  Router.get('/me/measurements/access', [MeasurementReleaseController, 'holders'])
  Router.post(
    '/measurements/link-codes',
    [MeasurementLinkController, 'createCode'],
    [limiter(30, 60)],
  )
  Router.delete('/me/measurement-grants/:grant', [MeasurementLinkController, 'revoke'])
  Router.patch('/measurements/:measurement/zones', [MeasurementController, 'setZones'])
  Router.patch('/measurements/:measurement/default', [MeasurementController, 'setDefault'])
})
Router.apiResource('/measurements', MeasurementController).middleware(client)

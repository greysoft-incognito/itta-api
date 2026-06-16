import ClientProfileController from 'src/app/http/controllers/social/ClientProfileController'
import MeasurementController from 'src/app/http/controllers/users/MeasurementController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const client = [auth, requireRole('client')]

Router.apiResource('/clients', ClientProfileController, {
  only: ['show', 'index'],
  middlewares: { index: optionalAuth, show: optionalAuth },
})

Router.middleware(client, () => {
  Router.patch('/measurements/:measurement/zones', [MeasurementController, 'setZones'])
  Router.patch('/measurements/:measurement/default', [MeasurementController, 'setDefault'])
})
Router.apiResource('/measurements', MeasurementController).middleware(client)

import ClientProfileController from 'src/app/http/controllers/ClientProfileController'
import MeasurementController from 'src/app/http/controllers/MeasurementController'
import { Router } from '@arkstack/driver-express'
import SewRequestController from 'src/app/http/controllers/SewRequestController'
import { auth } from '@arkstack/driver-express/middlewares'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const client = [auth, requireRole('client')]

Router.apiResource('/clients', ClientProfileController, {
  only: ['show', 'index'],
})

Router.apiResource('/requests', SewRequestController, {
  middlewares: {
    index: auth,
    show: auth,
    create: client,
    update: client,
    destroy: client,
  },
})

Router.middleware(client, () => {
  Router.patch('/measurements/:measurement/zones', [MeasurementController, 'setZones'])
  Router.patch('/measurements/:measurement/default', [MeasurementController, 'setDefault'])
})
Router.apiResource('/measurements', MeasurementController).middleware(client)

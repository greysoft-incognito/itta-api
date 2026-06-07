import ClientProfileController from 'src/app/http/controllers/ClientProfileController'
import MeasurementController from 'src/app/http/controllers/MeasurementController'
import { Router } from '@arkstack/driver-express'
import SewRequestController from 'src/app/http/controllers/SewRequestController'
import { auth } from '@arkstack/driver-express/middlewares'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const client = [auth, requireRole('client')]

Router.apiResource('/clients', ClientProfileController, {
  middlewares: {
    index: client,
    show: auth,
    create: client,
    update: client,
    destroy: client,
  },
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

Router.apiResource('/measurements', MeasurementController).middleware(client)

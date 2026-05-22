import ActivityController from 'src/app/http/controllers/ActivityController'
import BidController from 'src/app/http/controllers/BidController'
import CustomerProfileController from 'src/app/http/controllers/CustomerProfileController'
import DesignController from 'src/app/http/controllers/DesignController'
import DesignLikeController from 'src/app/http/controllers/DesignLikeController'
import FabricController from 'src/app/http/controllers/FabricController'
import FabricLikeController from 'src/app/http/controllers/FabricLikeController'
import FashioneerController from 'src/app/http/controllers/FashioneerController'
import JobController from 'src/app/http/controllers/JobController'
import MeasurementController from 'src/app/http/controllers/MeasurementController'
import NotificationController from 'src/app/http/controllers/NotificationController'
import { Router } from '@arkstack/driver-express'
import SewRequestController from 'src/app/http/controllers/SewRequestController'
import UserController from 'src/app/http/controllers/UserController'
import { auth } from '@arkstack/driver-express/middlewares'
import { importFile } from '@arkstack/common'
import { join } from 'node:path'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { readdir } from 'node:fs/promises'

Router.get('/', () => {
  return { data: { status: 'OK' }, message: 'OK' }
})

Router.apiResource('/users', UserController)
Router.apiResource('/customer-profiles', CustomerProfileController, {
  middlewares: [auth]
})
Router.apiResource('/fashioneers', FashioneerController)
Router.apiResource('/designs', DesignController, { middlewares: [optionalAuth] })
Router.apiResource('/fabrics', FabricController, { middlewares: [optionalAuth] })
Router.post('/designs/:design/likes', [DesignLikeController, 'create'], [auth])
Router.delete('/designs/:design/likes', [DesignLikeController, 'destroy'], [auth])
Router.post('/fabrics/:fabric/likes', [FabricLikeController, 'create'], [auth])
Router.delete('/fabrics/:fabric/likes', [FabricLikeController, 'destroy'], [auth])
Router.get('/customer/profile/:id', [CustomerProfileController, 'show'], [auth])
Router.apiResource('/requests', SewRequestController, { middlewares: [auth] })
Router.apiResource('/bids', BidController)
Router.apiResource('/jobs', JobController)
Router.apiResource('/measurements', MeasurementController, { middlewares: [auth] })
Router.apiResource('/notifications', NotificationController, { middlewares: [auth] })
Router.apiResource('/activities', ActivityController, { middlewares: [auth] })

await Router.group('/', async () => {
  const files = await readdir(join(process.cwd(), 'src/routes'), {
    withFileTypes: true,
    recursive: true
  })

  for (const file of files) {
    if (['api.ts', 'web.ts'].includes(file.name) || file.isDirectory())
      continue

    if (file.isFile() && !file.name.includes('.map') && !file.name.startsWith('api.')) {
      await importFile(join(file.parentPath, file.name))
    }
  }
})

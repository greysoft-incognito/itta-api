import ActivityController from 'src/app/http/controllers/ActivityController'
import BidController from 'src/app/http/controllers/BidController'
import CustomerProfileController from 'src/app/http/controllers/CustomerProfileController'
import DesignController from 'src/app/http/controllers/DesignController'
import FabricController from 'src/app/http/controllers/FabricController'
import FashioneerProfileController from 'src/app/http/controllers/FashioneerProfileController'
import JobController from 'src/app/http/controllers/JobController'
import MeasurementController from 'src/app/http/controllers/MeasurementController'
import NotificationController from 'src/app/http/controllers/NotificationController'
import { Router } from '@arkstack/driver-express'
import SewRequestController from 'src/app/http/controllers/SewRequestController'
import UserController from 'src/app/http/controllers/UserController'
import { importFile } from '@arkstack/common'
import { join } from 'node:path'
import { readdir } from 'node:fs/promises'

Router.get('/', () => {
  return { data: { status: 'OK' }, message: 'OK' }
})

Router.apiResource('/users', UserController)
Router.apiResource('/customer-profiles', CustomerProfileController)
Router.apiResource('/fashioneer-profiles', FashioneerProfileController)
Router.apiResource('/designs', DesignController)
Router.apiResource('/fabrics', FabricController)
Router.apiResource('/requests', SewRequestController)
Router.apiResource('/bids', BidController)
Router.apiResource('/jobs', JobController)
Router.apiResource('/measurements', MeasurementController)
Router.apiResource('/notifications', NotificationController)
Router.apiResource('/activities', ActivityController)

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

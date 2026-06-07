import ActivityController from 'src/app/http/controllers/ActivityController'
import NotificationController from 'src/app/http/controllers/NotificationController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'

Router.apiResource('/notifications', NotificationController, {
  except: ['create'],
}).middleware(auth)

Router.apiResource('/activities', ActivityController, {
  only: ['index', 'show'],
}).middleware(auth)

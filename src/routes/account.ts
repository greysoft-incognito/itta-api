import ActivityController from 'src/app/http/controllers/ActivityController'
import AvatarController from 'src/app/http/controllers/AvatarController'
import EntitlementController from 'src/app/http/controllers/EntitlementController'
import NotificationController from 'src/app/http/controllers/NotificationController'
import ProfileController from 'src/app/http/controllers/ProfileController'
import { Router } from '@arkstack/driver-express'
import SavedItemController from 'src/app/http/controllers/SavedItemController'
import { auth } from '@arkstack/driver-express/middlewares'

Router.apiResource('/notifications', NotificationController, {
  except: ['create'],
}).middleware(auth)

Router.apiResource('/activities', ActivityController, {
  only: ['index', 'show'],
}).middleware(auth)

Router.get('/me/profile', [ProfileController, 'show'], [auth])
Router.put('/me/profile', [ProfileController, 'update'], [auth])
Router.post('/me/avatar', [AvatarController, 'create'], [auth])
Router.delete('/me/avatar', [AvatarController, 'destroy'], [auth])
Router.get('/me/entitlements', [EntitlementController, 'index'], [auth])
Router.get('/me/saved/designs', [SavedItemController, 'designs'], [auth])
Router.get('/me/saved/fabrics', [SavedItemController, 'fabrics'], [auth])

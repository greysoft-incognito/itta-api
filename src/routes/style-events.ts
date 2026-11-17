import StyleEventController from 'src/app/http/controllers/catalog/StyleEventController'
import { Router } from '@arkstack/driver-express'
import { auth } from 'src/app/http/middlewares/auth'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const tailor = [auth, requireRole('tailor')]

// Style Day: live events for the marketplace banner, a style's tailors, and opting in or out.
Router.get('/style-events/live', [StyleEventController, 'live'])
Router.get('/style-events/:event/styles/:style', [StyleEventController, 'style'], [optionalAuth])
Router.post(
  '/style-events/:event/styles/:style/participation',
  [StyleEventController, 'join'],
  tailor,
)
Router.delete(
  '/style-events/:event/styles/:style/participation',
  [StyleEventController, 'leave'],
  tailor,
)

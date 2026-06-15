import CreatorProfileController from 'src/app/http/controllers/CreatorProfileController'
import { Router } from '@arkstack/driver-express'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'

Router.apiResource('/creators', CreatorProfileController, {
  only: ['index', 'show'],
  middlewares: { index: optionalAuth, show: optionalAuth },
})

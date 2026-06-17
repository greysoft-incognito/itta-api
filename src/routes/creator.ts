import CreatorProfileController from 'src/app/http/controllers/social/CreatorProfileController'
import { Router } from '@arkstack/driver-express'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'

Router.get('/creators/:creator/stats', [CreatorProfileController, 'stats'], [optionalAuth])
// Public handle lookup (/creators/@:handle on the client). Registered before the
// :creator resource so it isn't captured by the id route.
Router.get('/creators/handle/:handle', [CreatorProfileController, 'showByHandle'], [optionalAuth])

Router.apiResource('/creators', CreatorProfileController, {
  only: ['index', 'show'],
  middlewares: { index: optionalAuth, show: optionalAuth },
})

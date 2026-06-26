import TailorProfileController from 'src/app/http/controllers/social/TailorProfileController'
import { Router } from '@arkstack/driver-express'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'

Router.get('/tailors/:tailor/stats', [TailorProfileController, 'stats'], [optionalAuth])
// Public handle lookup (/tailors/@:handle on the client). Registered before the
// :tailor resource so it isn't captured by the id route.
Router.get('/tailors/handle/:handle', [TailorProfileController, 'showByHandle'], [optionalAuth])

Router.apiResource('/tailors', TailorProfileController, {
  only: ['index', 'show'],
  middlewares: { index: optionalAuth, show: optionalAuth },
})

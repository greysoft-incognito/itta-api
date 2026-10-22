import TailorProfileController from 'src/app/http/controllers/social/TailorProfileController'
import { Router } from '@arkstack/driver-express'
import { auth } from 'src/app/http/middlewares/auth'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

// The signed-in tailor's own dashboard counts.
Router.get('/me/tailor/stats', [TailorProfileController, 'myStats'], [auth, requireRole('tailor')])
Router.get('/tailors/:tailor/stats', [TailorProfileController, 'stats'], [optionalAuth])
// Public handle lookup (/tailors/@:handle on the client). Registered before the
// :tailor resource so it isn't captured by the id route.
Router.get('/tailors/handle/:handle', [TailorProfileController, 'showByHandle'], [optionalAuth])

Router.apiResource('/tailors', TailorProfileController, {
  only: ['index', 'show'],
  middlewares: { index: optionalAuth, show: optionalAuth },
})

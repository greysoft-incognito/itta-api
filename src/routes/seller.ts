import SellerProfileController from 'src/app/http/controllers/social/SellerProfileController'
import { Router } from '@arkstack/driver-express'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'

Router.get('/sellers/:seller/stats', [SellerProfileController, 'stats'], [optionalAuth])
Router.get('/sellers/:seller/reviews', [SellerProfileController, 'reviews'], [optionalAuth])
// Public handle lookup (/sellers/@:handle on the client). Registered before the
// :seller resource so it isn't captured by the id route.
Router.get('/sellers/handle/:handle', [SellerProfileController, 'showByHandle'], [optionalAuth])

Router.apiResource('/sellers', SellerProfileController, {
  only: ['index', 'show'],
  middlewares: { index: optionalAuth, show: optionalAuth },
})

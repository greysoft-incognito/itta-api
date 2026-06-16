import CreatorProfileController from 'src/app/http/controllers/social/CreatorProfileController'
import { Router } from '@arkstack/driver-express'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'

Router.get('/creators/:creator/stats', [CreatorProfileController, 'stats'], [optionalAuth])

Router.apiResource('/creators', CreatorProfileController, {
  only: ['index', 'show'],
  middlewares: { index: optionalAuth, show: optionalAuth },
})

import CreatorProfileController from 'src/app/http/controllers/CreatorProfileController'
import { Router } from '@arkstack/driver-express'

Router.apiResource('/creators', CreatorProfileController, {
  only: ['index', 'show'],
})

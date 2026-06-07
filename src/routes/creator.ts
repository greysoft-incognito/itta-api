import CreatorProfileController from 'src/app/http/controllers/CreatorProfileController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const creator = [auth, requireRole('creator')]

Router.apiResource('/creators', CreatorProfileController, {
  middlewares: {
    create: creator,
    update: creator,
    destroy: creator,
  },
})

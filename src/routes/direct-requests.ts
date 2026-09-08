import MeasurementReleaseController from 'src/app/http/controllers/work/MeasurementReleaseController'
import TailorInboxController from 'src/app/http/controllers/work/TailorInboxController'
import DirectSewRequestController from 'src/app/http/controllers/work/DirectSewRequestController'
import { Router } from '@arkstack/driver-express'
import { auth } from 'src/app/http/middlewares/auth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const client = [auth, requireRole('client')]
const tailor = [auth, requireRole('tailor')]

// Client side: create and manage direct sew requests to a tailor.
Router.middleware(client, () => {
  Router.get('/sew-requests', [DirectSewRequestController, 'index'])
  Router.post('/sew-requests', [DirectSewRequestController, 'create'])
  Router.patch('/sew-requests/:directSewRequest/cancel', [DirectSewRequestController, 'cancel'])
  Router.get('/sew-requests/:directSewRequest', [DirectSewRequestController, 'show'])
})

// Tailor side: inbox of incoming requests with accept/decline/reply.
Router.middleware(tailor, () => {
  Router.get('/tailor/inbox', [TailorInboxController, 'index'])
  Router.patch('/tailor/inbox/:directSewRequest/accept', [TailorInboxController, 'accept'])
  Router.patch('/tailor/inbox/:directSewRequest/decline', [TailorInboxController, 'decline'])
  Router.patch('/tailor/inbox/:directSewRequest/reply', [TailorInboxController, 'reply'])
  // §8.aa: coverage only, no values — enough to judge feasibility before
  // committing, without releasing the profile to a tailor who may decline.
  Router.get('/tailor/inbox/:directSewRequest/measurements/summary', [
    MeasurementReleaseController,
    'summaryForRequest',
  ])
  Router.get('/tailor/inbox/:directSewRequest', [TailorInboxController, 'show'])
})

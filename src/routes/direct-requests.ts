import CreatorInboxController from 'src/app/http/controllers/work/CreatorInboxController'
import DirectSewRequestController from 'src/app/http/controllers/work/DirectSewRequestController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const client = [auth, requireRole('client')]
const creator = [auth, requireRole('creator')]

// Client side: create and manage direct sew requests to a creator.
Router.middleware(client, () => {
  Router.get('/sew-requests', [DirectSewRequestController, 'index'])
  Router.post('/sew-requests', [DirectSewRequestController, 'create'])
  Router.patch('/sew-requests/:directSewRequest/cancel', [DirectSewRequestController, 'cancel'])
  Router.get('/sew-requests/:directSewRequest', [DirectSewRequestController, 'show'])
})

// Creator side: inbox of incoming requests with accept/decline/reply.
Router.middleware(creator, () => {
  Router.get('/creator/inbox', [CreatorInboxController, 'index'])
  Router.patch('/creator/inbox/:directSewRequest/accept', [CreatorInboxController, 'accept'])
  Router.patch('/creator/inbox/:directSewRequest/decline', [CreatorInboxController, 'decline'])
  Router.patch('/creator/inbox/:directSewRequest/reply', [CreatorInboxController, 'reply'])
  Router.get('/creator/inbox/:directSewRequest', [CreatorInboxController, 'show'])
})

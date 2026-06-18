import BidController from 'src/app/http/controllers/work/BidController'
import DashboardController from 'src/app/http/controllers/users/DashboardController'
import DisputeController from 'src/app/http/controllers/work/DisputeController'
import ExtensionController from 'src/app/http/controllers/work/ExtensionController'
import MaintenanceController from 'src/app/http/controllers/system/MaintenanceController'
import OrderController from 'src/app/http/controllers/work/OrderController'
import ReviewController from 'src/app/http/controllers/social/ReviewController'
import { Router } from '@arkstack/driver-express'
import SewRequestController from 'src/app/http/controllers/work/SewRequestController'
import { auth } from '@arkstack/driver-express/middlewares'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const client = [auth, requireRole('client')]
const creator = [auth, requireRole('creator')]

// Public sew posts. Static/`mine` routes precede `:sewRequest` so they are not
// captured as a post id.
Router.get('/sew-posts', [SewRequestController, 'index'], [optionalAuth])
Router.get('/sew-posts/preview', [SewRequestController, 'preview'], [optionalAuth])
Router.get('/sew-posts/mine', [SewRequestController, 'mine'], client)
Router.middleware(client, () => {
  Router.post('/sew-posts', [SewRequestController, 'create'])
  Router.patch('/sew-posts/:sewRequest/close', [SewRequestController, 'close'])
  Router.patch('/sew-posts/:sewRequest', [SewRequestController, 'update'])
})
Router.get('/sew-posts/:sewRequest', [SewRequestController, 'show'], [optionalAuth])

// Bids: post-scoped listing/placing, plus owner/creator commands.
Router.get('/me/shortlisted-bids', [BidController, 'shortlisted'], client)
Router.get('/sew-posts/:sewRequest/bids', [BidController, 'index'], [auth])
Router.post('/sew-posts/:sewRequest/bids', [BidController, 'create'], creator)
Router.middleware([auth], () => {
  Router.patch('/bids/:bid/shortlist', [BidController, 'shortlist'])
  Router.patch('/bids/:bid/viewed', [BidController, 'markViewed'])
  Router.patch('/bids/:bid/withdraw', [BidController, 'withdraw'])
  Router.post('/bids/:bid/accept', [BidController, 'accept'])
})

// Orders: participant-scoped read, plus lifecycle and extension commands.
Router.middleware([auth], () => {
  Router.get('/orders', [OrderController, 'index'])
  Router.patch('/orders/:job/milestones', [OrderController, 'advance'])
  Router.patch('/orders/:job/received', [OrderController, 'markReceived'])
  Router.post('/orders/:job/extensions', [ExtensionController, 'request'])
  Router.patch('/orders/:job/extensions/:extension/approve', [ExtensionController, 'approve'])
  Router.patch('/orders/:job/extensions/:extension/deny', [ExtensionController, 'deny'])
  Router.patch('/orders/:job/extensions/:extension/withdraw', [ExtensionController, 'withdraw'])
  Router.post('/orders/:job/reviews', [ReviewController, 'create'])
  Router.patch('/orders/:job/cancel', [OrderController, 'cancel'])
  Router.get('/orders/:job/dispute', [DisputeController, 'forOrder'])
  Router.post('/orders/:job/dispute', [DisputeController, 'open'])
  Router.post('/disputes/:dispute/messages', [DisputeController, 'postMessage'])
  Router.get('/orders/:job', [OrderController, 'show'])
})

// Admin-mediated dispute resolution and scheduled order maintenance.
Router.post('/disputes/:dispute/resolve', [DisputeController, 'resolve'], [auth, requireRole('admin')])
Router.post('/admin/orders/sweep', [MaintenanceController, 'sweepOrders'], [auth, requireRole('admin')])
Router.post('/admin/accounts/sweep', [MaintenanceController, 'sweepAccounts'], [auth, requireRole('admin')])
Router.post('/admin/media/sweep', [MaintenanceController, 'sweepMedia'], [auth, requireRole('admin')])

// Order reviews + dashboard.
Router.get('/creators/:creator/reviews', [ReviewController, 'forCreator'], [optionalAuth])
Router.middleware([auth], () => {
  Router.patch('/reviews/:orderReview/reply', [ReviewController, 'reply'])
  Router.get('/dashboard', [DashboardController, 'show'])
})

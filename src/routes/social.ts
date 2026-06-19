import BlockController from '@controllers/social/BlockController'
import FollowController from '@controllers/social/FollowController'
import ReportController from '@controllers/social/ReportController'
import { Router } from '@arkstack/driver-express'
import { auth, limiter } from '@arkstack/driver-express/middlewares'

// Follow graph for creator and client profiles.
Router.middleware([auth], () => {
  Router.get('/me/following', [FollowController, 'following'])
  Router.post('/creators/:creator/follow', [FollowController, 'followCreator'])
  Router.delete('/creators/:creator/follow', [FollowController, 'unfollowCreator'])
  Router.post('/clients/:client/follow', [FollowController, 'followClient'])
  Router.delete('/clients/:client/follow', [FollowController, 'unfollowClient'])

  // Blocks: stop direct requests in either direction; manage the blocked list.
  Router.get('/me/blocks', [BlockController, 'index'])
  Router.post('/creators/:creator/block', [BlockController, 'blockCreator'])
  Router.delete('/creators/:creator/block', [BlockController, 'unblockCreator'])
  Router.post('/clients/:client/block', [BlockController, 'blockClient'])
  Router.delete('/clients/:client/block', [BlockController, 'unblockClient'])

  // Content reports → moderation queue. Filing is rate-limited (abuse control).
  Router.post('/reports', [ReportController, 'create'], [limiter(10, 60)])
  Router.get('/me/reports', [ReportController, 'index'])
})

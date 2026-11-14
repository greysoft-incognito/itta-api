import BlockController from '@controllers/social/BlockController'
import FollowController from '@controllers/social/FollowController'
import ReportController from '@controllers/social/ReportController'
import { Router } from '@arkstack/driver-express'
import { limiter } from '@arkstack/driver-express/middlewares'
import { auth } from 'src/app/http/middlewares/auth'

// Follow graph for tailor, client and seller profiles.
Router.middleware([auth], () => {
  Router.get('/me/following', [FollowController, 'following'])
  Router.post('/tailors/:tailor/follow', [FollowController, 'followTailor'])
  Router.delete('/tailors/:tailor/follow', [FollowController, 'unfollowTailor'])
  Router.post('/clients/:client/follow', [FollowController, 'followClient'])
  Router.delete('/clients/:client/follow', [FollowController, 'unfollowClient'])
  Router.post('/sellers/:seller/follow', [FollowController, 'followSeller'])
  Router.delete('/sellers/:seller/follow', [FollowController, 'unfollowSeller'])

  // Blocks: stop direct requests in either direction; manage the blocked list.
  Router.get('/me/blocks', [BlockController, 'index'])
  Router.post('/tailors/:tailor/block', [BlockController, 'blockTailor'])
  Router.delete('/tailors/:tailor/block', [BlockController, 'unblockTailor'])
  Router.post('/clients/:client/block', [BlockController, 'blockClient'])
  Router.delete('/clients/:client/block', [BlockController, 'unblockClient'])

  // Content reports → moderation queue. Filing is rate-limited (abuse control).
  Router.post('/reports', [ReportController, 'create'], [limiter(10, 60)])
  Router.get('/me/reports', [ReportController, 'index'])
})

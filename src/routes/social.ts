import FollowController from 'src/app/http/controllers/social/FollowController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'

// Follow graph for creator and client profiles.
Router.middleware([auth], () => {
  Router.get('/me/following', [FollowController, 'following'])
  Router.post('/creators/:creator/follow', [FollowController, 'followCreator'])
  Router.delete('/creators/:creator/follow', [FollowController, 'unfollowCreator'])
  Router.post('/clients/:client/follow', [FollowController, 'followClient'])
  Router.delete('/clients/:client/follow', [FollowController, 'unfollowClient'])
})

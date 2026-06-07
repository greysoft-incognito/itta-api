import BidController from 'src/app/http/controllers/BidController'
import JobController from 'src/app/http/controllers/JobController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'

Router.apiResource('/bids', BidController, {
  only: ['index', 'show'],
}).middleware(auth)

Router.apiResource('/jobs', JobController, {
  only: ['index', 'show'],
}).middleware(auth)

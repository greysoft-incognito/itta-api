import FashionIdController from 'src/app/http/controllers/FashionIdController'
import { Router } from '@arkstack/driver-express'

Router.get('/fashion-id/:fashionId', [FashionIdController, 'show'])

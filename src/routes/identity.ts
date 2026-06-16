import FashionIdController from 'src/app/http/controllers/system/FashionIdController'
import { Router } from '@arkstack/driver-express'

Router.get('/fashion-id/:fashionId', [FashionIdController, 'show'])

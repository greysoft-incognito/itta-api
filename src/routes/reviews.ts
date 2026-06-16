import ProductReviewController from 'src/app/http/controllers/catalog/ProductReviewController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'

// type is one of: design | fabric | market (the market product's listing id).
Router.get('/products/:type/:id/reviews', [ProductReviewController, 'index'], [optionalAuth])
Router.post('/products/:type/:id/reviews', [ProductReviewController, 'create'], [auth])
Router.delete('/products/:type/:id/reviews', [ProductReviewController, 'destroy'], [auth])

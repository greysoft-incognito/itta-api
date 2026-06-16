import CatalogController from 'src/app/http/controllers/catalog/CatalogController'
import DesignController from 'src/app/http/controllers/catalog/DesignController'
import DesignLikeController from 'src/app/http/controllers/catalog/DesignLikeController'
import FabricController from 'src/app/http/controllers/catalog/FabricController'
import FabricLikeController from 'src/app/http/controllers/catalog/FabricLikeController'
import MarketListingController from 'src/app/http/controllers/catalog/MarketListingController'
import MarketplaceController from 'src/app/http/controllers/catalog/MarketplaceController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const creator = [auth, requireRole('creator')]

Router.get('/marketplace', [MarketplaceController, 'index'], [optionalAuth])

// Creator listing management is mounted under a static prefix so it never
// collides with the public `GET /marketplace/:marketListing` detail route.
Router.post('/marketplace/listings', [MarketListingController, 'create'], creator)
Router.patch('/marketplace/listings/:marketListing', [MarketListingController, 'update'], creator)
Router.delete('/marketplace/listings/:marketListing', [MarketListingController, 'destroy'], creator)

Router.get('/marketplace/:marketListing/related', [MarketplaceController, 'related'], [optionalAuth])
Router.get('/marketplace/:marketListing', [MarketplaceController, 'show'], [optionalAuth])

Router.get('/catalogs/:catalog/designs', [CatalogController, 'designs'], [optionalAuth])
Router.apiResource('/catalogs', CatalogController, {
  middlewares: {
    index: optionalAuth,
    show: optionalAuth,
    create: creator,
    update: creator,
    destroy: creator,
  },
})

// Static and nested discovery routes must precede the `:design` resource so
// `trending` is not captured as a design id.
Router.get('/designs/trending', [DesignController, 'trending'], [optionalAuth])
Router.get('/designs/:design/related', [DesignController, 'related'], [optionalAuth])

Router.apiResource('/designs', DesignController, {
  middlewares: {
    index: optionalAuth,
    show: optionalAuth,
    create: creator,
    update: creator,
    destroy: creator,
  },
})

Router.apiResource('/fabrics', FabricController, {
  middlewares: {
    index: optionalAuth,
    show: optionalAuth,
    create: creator,
    update: creator,
    destroy: creator,
  },
})

Router.middleware([auth], () => {
  Router.post('/designs/:design/likes', [DesignLikeController, 'create'])
  Router.delete('/designs/:design/likes', [DesignLikeController, 'destroy'])
  Router.post('/fabrics/:fabric/likes', [FabricLikeController, 'create'])
  Router.delete('/fabrics/:fabric/likes', [FabricLikeController, 'destroy'])
})

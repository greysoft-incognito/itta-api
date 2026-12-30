import CatalogController from 'src/app/http/controllers/catalog/CatalogController'
import DesignController from 'src/app/http/controllers/catalog/DesignController'
import DesignLikeController from 'src/app/http/controllers/catalog/DesignLikeController'
import FabricController from 'src/app/http/controllers/catalog/FabricController'
import FabricLikeController from 'src/app/http/controllers/catalog/FabricLikeController'
import MarketListingController from 'src/app/http/controllers/catalog/MarketListingController'
import MarketplaceController from 'src/app/http/controllers/catalog/MarketplaceController'
import { Router } from '@arkstack/driver-express'
import { auth } from 'src/app/http/middlewares/auth'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const tailor = [auth, requireRole('tailor')]
const seller = [auth, requireRole('seller')]

Router.get('/marketplace', [MarketplaceController, 'index'], [optionalAuth])

// Seller-facing listing management — `/me/seller/products` is the canonical
// surface; `/marketplace/listings` is kept as a back-compat alias. Both are
// owner-scoped to the authenticated seller (Phase 14B).
Router.get('/me/seller/products', [MarketListingController, 'index'], seller)
Router.post('/me/seller/products', [MarketListingController, 'create'], seller)
Router.get('/me/seller/products/:marketListing', [MarketListingController, 'show'], seller)
Router.patch('/me/seller/products/:marketListing', [MarketListingController, 'update'], seller)
Router.delete('/me/seller/products/:marketListing', [MarketListingController, 'destroy'], seller)

// Static prefix so it never collides with the public `GET /marketplace/:marketListing`.
Router.post('/marketplace/listings', [MarketListingController, 'create'], seller)
Router.patch('/marketplace/listings/:marketListing', [MarketListingController, 'update'], seller)
Router.delete('/marketplace/listings/:marketListing', [MarketListingController, 'destroy'], seller)

Router.get(
  '/marketplace/:marketListing/related',
  [MarketplaceController, 'related'],
  [optionalAuth],
)
Router.get('/marketplace/:marketListing', [MarketplaceController, 'show'], [optionalAuth])

Router.get('/tailors/:tailor/catalogs', [CatalogController, 'forTailor'], [optionalAuth])
Router.get('/tailors/:tailor/designs', [DesignController, 'forTailor'], [optionalAuth])
Router.get('/catalogs/:catalog/designs', [CatalogController, 'designs'], [optionalAuth])
Router.post('/catalogs/:catalog/archive', [CatalogController, 'archive'], tailor)
Router.post('/catalogs/:catalog/unarchive', [CatalogController, 'unarchive'], tailor)
Router.apiResource('/catalogs', CatalogController, {
  middlewares: {
    index: optionalAuth,
    show: optionalAuth,
    create: tailor,
    update: tailor,
    destroy: tailor,
  },
})

// Static and nested discovery routes must precede the `:design` resource so
// `trending` is not captured as a design id.
Router.get('/designs/trending', [DesignController, 'trending'], [optionalAuth])
Router.get('/designs/:design/related', [DesignController, 'related'], [optionalAuth])
Router.post('/designs/:design/archive', [DesignController, 'archive'], tailor)
Router.post('/designs/:design/unarchive', [DesignController, 'unarchive'], tailor)

Router.apiResource('/designs', DesignController, {
  middlewares: {
    index: optionalAuth,
    show: optionalAuth,
    create: tailor,
    update: tailor,
    destroy: tailor,
  },
})

// Fabrics are marketplace goods → seller-owned (Phase 14B).
Router.apiResource('/fabrics', FabricController, {
  middlewares: {
    index: optionalAuth,
    show: optionalAuth,
    create: seller,
    update: seller,
    destroy: seller,
  },
})

Router.middleware([auth], () => {
  Router.post('/designs/:design/likes', [DesignLikeController, 'create'])
  Router.delete('/designs/:design/likes', [DesignLikeController, 'destroy'])
  Router.post('/fabrics/:fabric/likes', [FabricLikeController, 'create'])
  Router.delete('/fabrics/:fabric/likes', [FabricLikeController, 'destroy'])
})

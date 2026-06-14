import CatalogController from 'src/app/http/controllers/CatalogController'
import DesignController from 'src/app/http/controllers/DesignController'
import DesignLikeController from 'src/app/http/controllers/DesignLikeController'
import FabricController from 'src/app/http/controllers/FabricController'
import FabricLikeController from 'src/app/http/controllers/FabricLikeController'
import MarketplaceController from 'src/app/http/controllers/MarketplaceController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRole } from 'src/app/http/middlewares/requireRole'

const creator = [auth, requireRole('creator')]

Router.get('/marketplace', [MarketplaceController, 'index'], [optionalAuth])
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

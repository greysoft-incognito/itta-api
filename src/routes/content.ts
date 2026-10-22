import CarouselController from 'src/app/http/controllers/catalog/CarouselController'
import CollectionController from 'src/app/http/controllers/catalog/CollectionController'
import ContentController from 'src/app/http/controllers/catalog/ContentController'
import RentalController from 'src/app/http/controllers/catalog/RentalController'
import { Router } from '@arkstack/driver-express'

// Public, read-only landing-page content config.
Router.get('/content', [ContentController, 'index'])

// The home hero carousel: slides live right now, in order.
Router.get('/carousel', [CarouselController, 'index'])

// Curated collections (spotlights / flash sales / feeds) behind `/c/:slug`.
// Static `/collections` precedes the `:collection` slug param.
Router.get('/collections', [CollectionController, 'index'])
Router.get('/collections/:collection', [CollectionController, 'show'])

// Public rental catalog. Static `/rentals` + `/rentals/terms/current` precede
// the `:rental` param so they aren't captured as an item id.
Router.get('/rentals', [RentalController, 'index'])
Router.get('/rentals/terms/current', [RentalController, 'terms'])
Router.get('/rentals/:rental', [RentalController, 'show'])

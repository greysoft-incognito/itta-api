import CollectionController from 'src/app/http/controllers/catalog/CollectionController'
import ContentController from 'src/app/http/controllers/catalog/ContentController'
import { Router } from '@arkstack/driver-express'

// Public, read-only landing-page content config.
Router.get('/content', [ContentController, 'index'])

// Curated collections (spotlights / flash sales / feeds) behind `/c/:slug`.
// Static `/collections` precedes the `:collection` slug param.
Router.get('/collections', [CollectionController, 'index'])
Router.get('/collections/:collection', [CollectionController, 'show'])

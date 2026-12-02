import { Router } from '@arkstack/driver-express'
import SearchController from 'src/app/http/controllers/catalog/SearchController'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'

// One public search across accounts and content, grouped by type.
Router.get('/search', [SearchController, 'index'], [optionalAuth])

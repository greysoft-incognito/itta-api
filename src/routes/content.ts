import ContentController from 'src/app/http/controllers/catalog/ContentController'
import { Router } from '@arkstack/driver-express'

// Public, read-only landing-page content config.
Router.get('/content', [ContentController, 'index'])

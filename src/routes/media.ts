import { Router } from '@arkstack/driver-express'
import MediaController from 'src/app/http/controllers/system/MediaController'

// Public on purpose: <img> tags can't send a bearer token, and media ids are
// random UUIDs. Every load redirects to a freshly signed bucket URL.
Router.get('/media/:media', [MediaController, 'show'])

import DeliveryController from 'src/app/http/controllers/delivery/DeliveryController'
import { Router } from '@arkstack/driver-express'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'

// Delivery rate card + authoritative quoting (§8.z). Both are readable
// anonymously so a pre-checkout estimate works before sign-in; when the caller
// IS authenticated, their own addresses resolve and upgrade the quote from
// zone banding to a real geo distance.
Router.get('/delivery/pricing', [DeliveryController, 'pricing'], [optionalAuth])
Router.post('/delivery/quote', [DeliveryController, 'quote'], [optionalAuth])

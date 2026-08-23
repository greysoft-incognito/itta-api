import DeliveryController from 'src/app/http/controllers/delivery/DeliveryController'
import RiderController from 'src/app/http/controllers/delivery/RiderController'
import { Router } from '@arkstack/driver-express'
import ShipmentController from 'src/app/http/controllers/delivery/ShipmentController'
import ShipmentRiderController from 'src/app/http/controllers/delivery/ShipmentRiderController'
import { auth } from 'src/app/http/middlewares/auth'
import { optionalAuth } from 'src/app/http/middlewares/optionalAuth'
import { requireRider } from 'src/app/http/middlewares/requireRider'

// Delivery rate card + authoritative quoting (§8.z). Both are readable
// anonymously so a pre-checkout estimate works before sign-in; when the caller
// IS authenticated, their own addresses resolve and upgrade the quote from
// zone banding to a real geo distance.
Router.get('/delivery/pricing', [DeliveryController, 'pricing'], [optionalAuth])
Router.post('/delivery/quote', [DeliveryController, 'quote'], [optionalAuth])

// ── Rider surface ───────────────────────────────────────────────────────────
// Rider is a User-level capability (admin-provisioned, never self-registered),
// resolved by `requireRider` — not a profile, so none of this reads the
// X-Itta-Profile header.
Router.middleware([auth, requireRider], () => {
  Router.get('/me/rider', [RiderController, 'me'])
  Router.patch('/me/rider/availability', [RiderController, 'availability'])
  Router.get('/me/rider/offers', [RiderController, 'offers'])
  Router.get('/me/rider/active', [RiderController, 'active'])
  Router.get('/me/rider/history', [RiderController, 'history'])
  Router.get('/me/rider/earnings', [RiderController, 'earnings'])

  Router.post('/shipments/:shipment/accept', [ShipmentRiderController, 'accept'])
  Router.post('/shipments/:shipment/decline', [ShipmentRiderController, 'decline'])
  Router.post('/shipments/:shipment/pickup', [ShipmentRiderController, 'pickup'])
  Router.post('/shipments/:shipment/deliver', [ShipmentRiderController, 'deliver'])
  Router.post('/shipments/:shipment/fail', [ShipmentRiderController, 'fail'])
})

// ── Counterparty surface ────────────────────────────────────────────────────
// The client / tailor / seller whose item is being moved. Visibility is by the
// User id on the party snapshots, so it survives a profile switch mid-order.
// Static `/me/shipments` precedes the `:shipment` param routes.
Router.middleware([auth], () => {
  Router.get('/me/shipments', [ShipmentController, 'index'])
  Router.get('/orders/:job/shipments', [ShipmentController, 'forOrder'])
  Router.get('/me/rentals/:rental/shipments', [ShipmentController, 'forRental'])
  Router.post('/shipments/:shipment/request-pickup', [ShipmentController, 'requestPickup'])
  Router.patch('/shipments/:shipment/cancel', [ShipmentController, 'cancel'])
  Router.get('/shipments/:shipment', [ShipmentController, 'show'])
})

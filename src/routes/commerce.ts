import AddressController from 'src/app/http/controllers/AddressController'
import CheckoutController from 'src/app/http/controllers/CheckoutController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'

// Shipping / fitting addresses. The `/default` action precedes the `:address` param.
Router.middleware([auth], () => {
  Router.get('/me/addresses', [AddressController, 'index'])
  Router.post('/me/addresses', [AddressController, 'create'])
  Router.patch('/me/addresses/:address/default', [AddressController, 'setDefault'])
  Router.patch('/me/addresses/:address', [AddressController, 'update'])
  Router.delete('/me/addresses/:address', [AddressController, 'destroy'])

  // Marketplace checkout → pending-payment orders (one per seller).
  Router.post('/checkout', [CheckoutController, 'create'])
})

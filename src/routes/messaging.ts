import MessageController from 'src/app/http/controllers/MessageController'
import { Router } from '@arkstack/driver-express'
import { auth } from '@arkstack/driver-express/middlewares'

// Conversation threads. Static routes precede the context-addressed ones.
Router.middleware([auth], () => {
  Router.get('/conversations', [MessageController, 'conversations'])
  Router.get('/messages/unread-count', [MessageController, 'unreadTotal'])

  Router.get('/orders/:job/messages', [MessageController, 'orderMessages'])
  Router.post('/orders/:job/messages', [MessageController, 'sendOrderMessage'])
  Router.post('/orders/:job/messages/read', [MessageController, 'readOrderMessages'])

  Router.get('/bids/:bid/messages', [MessageController, 'bidMessages'])
  Router.post('/bids/:bid/messages', [MessageController, 'sendBidMessage'])
  Router.post('/bids/:bid/messages/read', [MessageController, 'readBidMessages'])
})

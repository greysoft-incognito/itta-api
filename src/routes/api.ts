import { Router } from '@arkstack/driver-express'
import IttaController from 'src/app/http/controllers/IttaController'
import UserController from 'src/app/http/controllers/UserController'

Router.get('/', [IttaController, 'health'])

Router.post('/auth/login', [IttaController, 'login'])
Router.post('/auth/register', [IttaController, 'register'])
Router.get('/auth/me', [IttaController, 'me'])

Router.get('/profiles/customer', [IttaController, 'customerProfile'])
Router.put('/profiles/customer', [IttaController, 'updateCustomerProfile'])
Router.get('/profiles/fashioneer', [IttaController, 'fashioneerProfile'])
Router.put('/profiles/fashioneer', [IttaController, 'updateFashioneerProfile'])

Router.post('/designs/search', [IttaController, 'searchDesigns'])
Router.post('/designs', [IttaController, 'createDesign'])
Router.get('/designs/tag/:tag', [IttaController, 'designByTag'])
Router.get('/designs/:id', [IttaController, 'designDetail'])
Router.post('/designs/:id/bookmark', [IttaController, 'bookmarkDesign'])

Router.get('/fabrics', [IttaController, 'fabrics'])
Router.get('/fabrics/tag/:tag', [IttaController, 'fabricByTag'])
Router.get('/fabrics/:id', [IttaController, 'fabricDetail'])

Router.get('/requests', [IttaController, 'requests'])
Router.post('/requests', [IttaController, 'createRequest'])
Router.get('/requests/:id', [IttaController, 'requestDetail'])
Router.get('/requests/:id/bids', [IttaController, 'bidsForRequest'])

Router.post('/bids', [IttaController, 'createBid'])
Router.post('/bids/:id/viewed', [IttaController, 'markBidViewed'])

Router.get('/jobs', [IttaController, 'jobs'])
Router.post('/jobs', [IttaController, 'createJob'])
Router.put('/jobs/:id/status', [IttaController, 'updateJobStatus'])
Router.post('/jobs/:id/extension', [IttaController, 'requestJobExtension'])
Router.post('/jobs/:id/progress', [IttaController, 'addJobProgress'])

Router.get('/measurements', [IttaController, 'measurements'])
Router.put('/measurements/:id', [IttaController, 'updateMeasurement'])
Router.get('/measurements/code/:code', [IttaController, 'measurementByCode'])

Router.get('/notifications', [IttaController, 'notifications'])
Router.post('/notifications/:id/read', [IttaController, 'markNotificationRead'])

Router.apiResource('/users', UserController)

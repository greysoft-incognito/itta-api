import { Router } from '@arkstack/driver-express'
import SystemController from 'src/app/http/controllers/system/SystemController'

Router.get('/', () => {
  return { data: { status: 'OK' }, message: 'OK' }
})
Router.get('/health', [SystemController, 'health'])
Router.get('/ready', [SystemController, 'ready'])
Router.get('/metrics', [SystemController, 'metrics'])

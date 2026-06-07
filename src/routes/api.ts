import { Router } from '@arkstack/driver-express'

await Router
  .group('/', 'src/routes')
  .when((e) => !e.includes('/api.') && !e.includes('/web.')) 

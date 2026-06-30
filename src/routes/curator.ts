import CuratorDesignerController from 'src/app/http/controllers/curator/DesignerController'
import CuratorSubmissionController from 'src/app/http/controllers/curator/SubmissionController'
import { Router } from '@arkstack/driver-express'
import { auth } from 'src/app/http/middlewares/auth'
import { requireCurator } from 'src/app/http/middlewares/requireCurator'

// Curator surface (Phase 15): the design-submission queue + the fashion-designer
// registry. Auth + curator-gated (curation_code). Static segments precede params.
Router.middleware([auth, requireCurator], () => {
  Router.get('/me/curator/stats', [CuratorSubmissionController, 'stats'])
  Router.get('/me/curator/submissions', [CuratorSubmissionController, 'index'])
  Router.post('/me/curator/submissions', [CuratorSubmissionController, 'store'])
  Router.get('/me/curator/submissions/:submission', [CuratorSubmissionController, 'show'])
  Router.patch('/me/curator/submissions/:submission', [CuratorSubmissionController, 'update'])
  Router.delete('/me/curator/submissions/:submission', [CuratorSubmissionController, 'destroy'])

  Router.get('/curator/designers', [CuratorDesignerController, 'index'])
  Router.post('/curator/designers', [CuratorDesignerController, 'store'])
  Router.get('/curator/designers/:designer', [CuratorDesignerController, 'show'])
})

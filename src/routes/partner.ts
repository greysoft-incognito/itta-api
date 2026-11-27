import { partnerClient, partnerGrant } from 'src/app/http/middlewares/partnerAuth'

import PartnerLinkController from 'src/app/http/controllers/partners/PartnerLinkController'
import { Router } from '@arkstack/driver-express'
import { limiter } from '@arkstack/driver-express/middlewares'

// Partner measurement API, server to server. Every call signs in with the
// partner's HTTP Basic credentials; per-user calls add the `X-Itta-Grant` token.
Router.group(
  'partner/v1/',
  () => {
    Router.post('/links', [PartnerLinkController, 'store'], [limiter(30, 60)])
    Router.delete('/links/current', [PartnerLinkController, 'destroy'], [partnerGrant()])
  },
  [partnerClient, limiter(600, 60)],
)

export default () => {}

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Media } from '@app/models/Media'

/**
 * How long a client may reuse the redirect. Kept well inside the signed URL's
 * 30-minute lifetime so a cached redirect never lands on an expired signature.
 */
const REDIRECT_MAX_AGE_SECONDS = 10 * 60

/**
 * MediaController
 *
 * Serves the permanent `/api/media/:id` links that `Media.resolveUrl()` hands out.
 * Buckets are private and signed URLs expire, so clients hold this link and
 * every load is redirected to a freshly signed bucket URL.
 */
export default class MediaController extends BaseController {
  /** GET /api/media/:media — 302 to a URL that loads the file right now. */
  @Bind()
  async show(media: Media) {
    const res = this.ctx.res

    res.setHeader('Cache-Control', `private, max-age=${REDIRECT_MAX_AGE_SECONDS}`)

    return res.redirect(302, await media.signedUrl())
  }
}

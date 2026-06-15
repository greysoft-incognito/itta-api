import { BaseController } from '@controllers/BaseController'
import { UserNotification } from '@app/models/UserNotification'
import { unreadMessageCount } from 'src/app/support/conversations'

/**
 * SyncController
 *
 * A single lightweight poll for navigation badges. Combined with the cursor
 * params on the resource endpoints (messages `?after`, notifications/activity
 * newest-first lists), this is the documented polling strategy in lieu of
 * WebSockets: the client polls `GET /sync` for unread counts and a server time,
 * then fetches only what changed via the per-resource cursors.
 */
export default class SyncController extends BaseController {
    async show () {
        const userId = this.ctx.req.user!.id

        const notifications = Number(await UserNotification.query().where({ userId, readAt: null }).count())
        const messages = await unreadMessageCount(userId)

        return {
            status: 'success',
            message: 'OK',
            code: 200,
            data: {
                notifications: { unread: notifications },
                messages: { unread: messages },
                serverTime: new Date().toISOString(),
            },
        }
    }
}

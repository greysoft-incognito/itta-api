import { BaseController } from '@controllers/BaseController'
import { Conversation } from '@app/models/Conversation'
import { UserNotification } from '@app/models/UserNotification'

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
        const role = this.ctx.req.user!.role

        const notifications = Number(await UserNotification.query().where({ userId, readAt: null }).count())

        const threads = await Conversation.query()
            .when(role === 'client', q => q.where({ clientId: userId }))
            .when(role === 'creator', q => q.where({ creatorId: userId }))
            .scope('withCounts', userId)
            .get()
        const messages = threads.all().reduce((sum, thread) => sum + Number(thread.unreadCount ?? 0), 0)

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

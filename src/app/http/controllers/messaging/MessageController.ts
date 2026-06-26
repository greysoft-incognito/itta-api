import { ParticipantRole, bidConversation, orderConversation, participantRole } from 'src/app/support/conversations'

import { BaseController } from '@controllers/BaseController'
import { Bid } from '@app/models/Bid'
import { Conversation } from '@app/models/Conversation'
import ConversationCollection from 'src/app/http/resources/ConversationCollection'
import { Job } from '@app/models/Job'
import { Message } from '@app/models/Message'
import MessageCollection from 'src/app/http/resources/MessageCollection'
import MessageResource from 'src/app/http/resources/MessageResource'
import { hydrateMedia, syncMedia } from 'src/app/support/media'
import { notify } from 'src/app/support/events'

function take (value: unknown, fallback: number, max = 100): number {
    const limit = Number(value)

    return Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), max) : fallback
}

/**
 * MessageController
 *
 * Two-party conversation threads scoped to an order or a bid. Lists threads with
 * unread counts, serves messages with backward cursor pagination, sends messages
 * (notifying the recipient), and tracks per-participant read marks.
 */
export default class MessageController extends BaseController {
    /** All threads the user participates in, most-recent first, with unread counts. */
    async conversations () {
        const userId = this.userId()
        const role = this.ctx.req.user!.role

        const threads = await Conversation.query()
            .when(role === 'client', q => q.where({ clientId: userId }))
            .when(role === 'tailor', q => q.where({ providerId: userId }))
            .orderBy([{ lastMessageAt: 'desc' }, { id: 'desc' }])
            .scope('withCounts', userId)
            .scope('withLastMessage')
            .get()

        return new ConversationCollection(threads).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Total unread messages across the user's threads (for a nav badge). */
    async unreadTotal () {
        return {
            status: 'success', message: 'OK', code: 200,
            data: { unread: await Message.unreadMessageCount(this.userId()) },
        }
    }

    async orderMessages () {
        const { conversation } = await this.forOrder()

        return this.thread(conversation)
    }

    async sendOrderMessage () {
        const { conversation, role } = await this.forOrder()

        return this.send(conversation, role)
    }

    async readOrderMessages () {
        const { conversation, role } = await this.forOrder()

        return this.markRead(conversation, role)
    }

    async bidMessages () {
        const { conversation } = await this.forBid()

        return this.thread(conversation)
    }

    async sendBidMessage () {
        const { conversation, role } = await this.forBid()

        return this.send(conversation, role)
    }

    async readBidMessages () {
        const { conversation, role } = await this.forBid()

        return this.markRead(conversation, role)
    }

    private async forOrder (): Promise<{ conversation: Conversation, role: ParticipantRole }> {
        const order = await Job.query().findOrFail(String(this.params.job))
        const conversation = await orderConversation(order, this.userId())

        return { conversation, role: participantRole(conversation, this.userId()) }
    }

    private async forBid (): Promise<{ conversation: Conversation, role: ParticipantRole }> {
        const bid = await Bid.query().findOrFail(String(this.params.bid))
        const conversation = await bidConversation(bid, this.userId())

        return { conversation, role: participantRole(conversation, this.userId()) }
    }

    /**
     * Messages oldest→newest. Page backward through history with
     * `?before=<createdAt>`; poll forward for new messages with `?after=<createdAt>`.
     */
    private async thread (conversation: Conversation) {
        const limit = take(this.query.limit, 50)
        const after = this.query.after ? new Date(String(this.query.after)) : null
        const before = this.query.before ? new Date(String(this.query.before)) : null

        const base = () => Message.query().where({ conversationId: conversation.id }).limit(limit)
        const items = after
            // Forward poll: messages newer than the cursor, in order.
            ? (await base().where({ createdAt: { gt: after } }).orderBy([{ createdAt: 'asc' }, { id: 'asc' }]).get()).all()
            // Backward history: newest page, returned chronologically.
            : (await base().when(before, q => q.where({ createdAt: { lt: before! } }))
                .orderBy([{ createdAt: 'desc' }, { id: 'desc' }]).get()).all().reverse()

        // Photos are attached via the shared media service; resolve their URLs.
        await hydrateMedia(items as never[], 'Message', 'photos', 'photoUrls')

        const read = (message: unknown, key: string) => (message as { getAttribute: (k: string) => unknown }).getAttribute(key)

        return new MessageCollection(items).additional({
            status: 'success',
            message: 'OK',
            code: 200,
            conversation: {
                id: conversation.id,
                contextType: conversation.contextType,
                contextId: conversation.contextId,
                unreadCount: Number(conversation.unreadCount ?? 0),
            },
            // Backward cursor (load older); the client polls forward with the newest createdAt.
            nextCursor: !after && items.length === limit ? read(items[0], 'createdAt') : null,
            latestCursor: items.length ? read(items[items.length - 1], 'createdAt') : (after ?? before ?? null),
        })
    }

    private async send (conversation: Conversation, role: ParticipantRole) {
        // `photos` are ids of media the sender previously uploaded (via /me/uploads);
        // raw URLs are never accepted — attachment is owner-scoped by the media service.
        const data = await this.validate({ body: ['required', 'string'], photos: ['nullable', 'array'] })

        const message = await new Message().fill({
            conversationId: conversation.id, senderId: this.userId(), fromRole: role, body: data.body,
        }).save()
        await syncMedia({
            attachableType: 'Message', attachableId: message.id, collection: 'photos',
            mediaIds: Array.isArray(data.photos) ? data.photos.map(String) : [], ownerId: this.userId(),
        })
        await conversation.fill({ lastMessageAt: new Date() }).save()
        await this.notifyRecipient(conversation, role, String(data.body))

        await hydrateMedia([message] as never[], 'Message', 'photos', 'photoUrls')

        return new MessageResource(message).additional({
            status: 'success', message: 'Message sent', code: 201,
        }).response().setStatusCode(201)
    }

    private async markRead (conversation: Conversation, role: ParticipantRole) {
        const field = role === 'client' ? 'clientLastReadAt' : 'providerLastReadAt'
        await conversation.fill({ [field]: new Date() }).save()

        return { status: 'success', message: 'Marked read', code: 200, data: { unread: 0 } }
    }

    private async notifyRecipient (conversation: Conversation, senderRole: ParticipantRole, body: string): Promise<void> {
        const recipientId = senderRole === 'client' ? conversation.providerId : conversation.clientId

        // Each message is a distinct event, so no dedupe key.
        await notify({
            userId: recipientId,
            type: 'message',
            title: 'New message',
            description: body.slice(0, 120),
            meta: { conversationId: conversation.id, contextType: conversation.contextType, contextId: conversation.contextId },
        })
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}

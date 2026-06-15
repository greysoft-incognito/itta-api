import { ParticipantRole, bidConversation, orderConversation, participantRole, unreadCount } from 'src/app/support/conversations'

import { BaseController } from '@controllers/BaseController'
import { Bid } from '@app/models/Bid'
import { Conversation } from '@app/models/Conversation'
import ConversationCollection from 'src/app/http/resources/ConversationCollection'
import { Job } from '@app/models/Job'
import { Message } from '@app/models/Message'
import MessageCollection from 'src/app/http/resources/MessageCollection'
import MessageResource from 'src/app/http/resources/MessageResource'
import { UserNotification } from '@app/models/UserNotification'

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

        const threads = (await Conversation.query()
            .when(role === 'client', q => q.where({ clientId: userId }))
            .when(role === 'creator', q => q.where({ creatorId: userId }))
            .orderBy([{ lastMessageAt: 'desc' }, { id: 'desc' }])
            .get()).all()

        for (const thread of threads) {
            const seat = participantRole(thread, userId)
            thread.setAttribute('unreadCount', await unreadCount(thread, seat))
            const last = await Message.query().where({ conversationId: thread.id }).orderBy([{ createdAt: 'desc' }, { id: 'desc' }]).first()
            thread.setAttribute('lastMessage', last ? new MessageResource(last).data() : null)
        }

        return new ConversationCollection(threads).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Total unread messages across the user's threads (for a nav badge). */
    async unreadTotal () {
        const userId = this.userId()
        const role = this.ctx.req.user!.role
        const threads = (await Conversation.query()
            .when(role === 'client', q => q.where({ clientId: userId }))
            .when(role === 'creator', q => q.where({ creatorId: userId }))
            .get()).all()

        let total = 0
        for (const thread of threads) total += await unreadCount(thread, participantRole(thread, userId))

        return { status: 'success', message: 'OK', code: 200, data: { unread: total } }
    }

    async orderMessages () {
        const { conversation, role } = await this.forOrder()

        return this.thread(conversation, role)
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
        const { conversation, role } = await this.forBid()

        return this.thread(conversation, role)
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
        const conversation = await orderConversation(order)

        return { conversation, role: participantRole(conversation, this.userId()) }
    }

    private async forBid (): Promise<{ conversation: Conversation, role: ParticipantRole }> {
        const bid = await Bid.query().findOrFail(String(this.params.bid))
        const conversation = await bidConversation(bid)

        return { conversation, role: participantRole(conversation, this.userId()) }
    }

    /** Messages oldest→newest, paged backward via `?before=<createdAt>`. */
    private async thread (conversation: Conversation, role: ParticipantRole) {
        const limit = take(this.query.limit, 50)
        const before = this.query.before ? String(this.query.before) : null

        const query = Message.query()
            .where({ conversationId: conversation.id })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .limit(limit)
        if (before) query.whereRaw('"created_at" < ?', [before])

        const items = (await query.get()).all().reverse()

        return new MessageCollection(items).additional({
            status: 'success',
            message: 'OK',
            code: 200,
            conversation: {
                id: conversation.id,
                contextType: conversation.contextType,
                contextId: conversation.contextId,
                unreadCount: await unreadCount(conversation, role),
            },
            nextCursor: items.length === limit ? (items[0] as { getAttribute: (k: string) => unknown }).getAttribute('createdAt') : null,
        })
    }

    private async send (conversation: Conversation, role: ParticipantRole) {
        const data = await this.validate({ body: ['required', 'string'], photoUrls: ['nullable', 'array'] })

        const message = await new Message().fill({
            conversationId: conversation.id, senderId: this.userId(), fromRole: role,
            body: data.body, photoUrls: data.photoUrls ?? [],
        }).save()
        await conversation.fill({ lastMessageAt: new Date().toISOString() }).save()
        await this.notifyRecipient(conversation, role, String(data.body))

        return new MessageResource(message).additional({
            status: 'success', message: 'Message sent', code: 201,
        }).response().setStatusCode(201)
    }

    private async markRead (conversation: Conversation, role: ParticipantRole) {
        const field = role === 'client' ? 'clientLastReadAt' : 'creatorLastReadAt'
        await conversation.fill({ [field]: new Date().toISOString() }).save()

        return { status: 'success', message: 'Marked read', code: 200, data: { unread: 0 } }
    }

    private async notifyRecipient (conversation: Conversation, senderRole: ParticipantRole, body: string): Promise<void> {
        const recipientId = senderRole === 'client' ? conversation.creatorId : conversation.clientId

        await new UserNotification().fill({
            userId: recipientId,
            type: 'message',
            title: 'New message',
            description: body.slice(0, 120),
            meta: { conversationId: conversation.id, contextType: conversation.contextType, contextId: conversation.contextId },
        }).save()
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}

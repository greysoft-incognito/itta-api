import { Resource } from 'resora'

/**
 * ConversationResource
 *
 * A thread summary for the conversation list: context, participants, the last
 * message preview, and the requester's unread count (attached by the controller).
 */
export default class ConversationResource extends Resource {
    data () {
        const lastMessage = this.resource.getAttribute?.('lastMessage') as Record<string, unknown> | null

        return {
            id: this.id,
            contextType: this.contextType,
            contextId: this.contextId,
            clientId: this.clientId,
            creatorId: this.creatorId,
            lastMessageAt: this.lastMessageAt ?? null,
            lastMessage: lastMessage ?? null,
            unreadCount: Number(this.resource.getAttribute?.('unreadCount') ?? 0),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}

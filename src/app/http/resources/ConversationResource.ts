import { Resource } from 'resora'

/**
 * ConversationResource
 *
 * A thread summary for the conversation list: context, participants, the latest
 * message preview, and the requester's unread count — all computed by the
 * `withCounts` / `withLastMessage` scopes.
 */
export default class ConversationResource extends Resource {
    data () {
        const get = (key: string) => this.resource.getAttribute?.(key)
        const lastMessageId = get('last_message_id')

        return {
            id: this.id,
            contextType: this.contextType,
            contextId: this.contextId,
            clientId: this.clientId,
            providerId: this.providerId,
            lastMessageAt: this.lastMessageAt ?? null,
            lastMessage: lastMessageId
                ? {
                    id: lastMessageId,
                    body: get('last_message_body') ?? null,
                    fromRole: get('last_message_from_role') ?? null,
                    createdAt: get('last_message_created_at') ?? null,
                }
                : null,
            unreadCount: Number(get('unreadCount') ?? this.unreadCount ?? 0),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}

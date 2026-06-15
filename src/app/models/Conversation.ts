import { Message } from './Message'
import { Model } from 'arkormx'
import { User } from './User'

export type ConversationContext = 'order' | 'bid'

/**
 * Conversation
 *
 * A two-party thread between a client and a creator, scoped to an order or a bid
 * context. Per-participant `*LastReadAt` marks drive unread counts.
 */
export class Conversation extends Model {
    protected static table = 'conversations'

    declare id: string
    declare contextType: ConversationContext
    declare contextId: string
    declare clientId: string
    declare creatorId: string
    declare clientLastReadAt?: string | null
    declare creatorLastReadAt?: string | null
    declare lastMessageAt?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        contextType: 'context_type',
        contextId: 'context_id',
        clientId: 'client_id',
        creatorId: 'creator_id',
        clientLastReadAt: 'client_last_read_at',
        creatorLastReadAt: 'creator_last_read_at',
        lastMessageAt: 'last_message_at',
    }

    messages () {
        return this.hasMany(Message, 'conversationId', 'id')
    }

    client () {
        return this.belongsTo(User, 'clientId', 'id')
    }

    creator () {
        return this.belongsTo(User, 'creatorId', 'id')
    }
}

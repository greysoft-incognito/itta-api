import { Model, QueryBuilder } from 'arkormx'

import { Message } from './Message'
import { User } from './User'
import { stripComputedAttributes } from 'src/app/support/computed-attributes'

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
    declare clientLastReadAt?: Date | string | null
    declare creatorLastReadAt?: Date | string | null
    declare lastMessageAt?: Date | string | null
    declare createdAt: Date
    declare updatedAt: Date
    declare unreadCount: number

    protected static columns = {
        contextType: 'context_type',
        contextId: 'context_id',
        clientId: 'client_id',
        creatorId: 'creator_id',
        clientLastReadAt: 'client_last_read_at',
        creatorLastReadAt: 'creator_last_read_at',
        lastMessageAt: 'last_message_at',
        unreadCount: 'unread_count'
    }

    protected static booted () {
        // These are scope-computed (withCount / correlated subqueries), not
        // columns, so they must never be written back when a scoped conversation
        // is saved.
        this.saving((conversation: Conversation) => stripComputedAttributes(conversation, [
            'unreadCount', 'unread_count',
            'last_message_id', 'last_message_body', 'last_message_from_role', 'last_message_created_at',
        ]))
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

    scopeWithCounts (query: QueryBuilder<this>, userId: string) {
        query.withCount({
            'messages as unread_count': (q) => {
                q.whereRaw(`
                    messages.from_role = CASE
                        WHEN conversations.client_id = ? THEN 'creator'
                        WHEN conversations.creator_id = ? THEN 'client'
                    END
                `, [userId, userId]
                ).whereRaw(`
                    messages.created_at > COALESCE(
                    (
                        CASE
                            WHEN conversations.client_id = ? THEN conversations.client_last_read_at
                            WHEN conversations.creator_id = ? THEN conversations.creator_last_read_at
                        END
                    )::timestamp,
                    '1970-01-01'::timestamp
                )
            `, [userId, userId])
            },
        })
    }

    /** Attach the latest message's preview via correlated subqueries. */
    scopeWithLastMessage (query: QueryBuilder<this>) {
        const latest = (column: string) =>
            `(select m.${column} from messages m where m.conversation_id = conversations.id order by m.created_at desc limit 1)`

        query.addSelect(`${latest('id')} as "last_message_id"`)
        query.addSelect(`${latest('body')} as "last_message_body"`)
        query.addSelect(`${latest('from_role')} as "last_message_from_role"`)
        query.addSelect(`${latest('created_at')} as "last_message_created_at"`)
    }
}

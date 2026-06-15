import { CastMap, Model } from 'arkormx'

import { User } from './User'

/**
 * Message
 *
 * One message in a conversation thread.
 */
export class Message extends Model {
    protected static table = 'messages'

    declare id: string
    declare conversationId: string
    declare senderId: string
    declare fromRole: 'client' | 'creator'
    declare body: string
    declare photoUrls?: string[] | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        conversationId: 'conversation_id',
        senderId: 'sender_id',
        fromRole: 'from_role',
        photoUrls: 'photo_urls',
    }

    protected override casts: CastMap = {
        photoUrls: 'json',
    }

    sender () {
        return this.belongsTo(User, 'senderId', 'id')
    }

    /**
     * Total unread messages for a user across every thread they participate in — a
     * single aggregate over a messages⋈conversations join (no per-thread rows are
     * loaded). A message is unread when it is from the other party and newer than
     * the user's last-read mark on that thread.
     */
    static async unreadMessageCount (userId: string): Promise<number> {
        const count = await this.query()
            .join('conversations', 'conversations.id', '=', 'messages.conversation_id')
            .whereRaw('(conversations.client_id = ? OR conversations.creator_id = ?)', [userId, userId])
            .whereRaw('messages.from_role = CASE WHEN conversations.client_id = ? THEN \'creator\' ELSE \'client\' END', [userId])
            .whereRaw(`
            messages.created_at > COALESCE(
                CASE
                    WHEN conversations.client_id = ? THEN conversations.client_last_read_at
                    ELSE conversations.creator_last_read_at
                END,
                '1970-01-01'::timestamp
            )
        `, [userId])
            .count()

        return Number(count)
    }
}

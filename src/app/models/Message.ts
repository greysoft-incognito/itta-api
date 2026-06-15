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
}

import { Conversation, ConversationContext } from '@app/models/Conversation'

import { Bid } from '@app/models/Bid'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { Job } from '@app/models/Job'
import { Message } from '@app/models/Message'
import { RequestException } from '@arkstack/common'
import { SewRequest } from '@app/models/SewRequest'

async function findOrCreate (
    contextType: ConversationContext,
    contextId: string,
    clientId: string | null,
    creatorId: string | null,
    userId: string
): Promise<Conversation> {
    if (!clientId || !creatorId) throw new RequestException('This conversation is unavailable', 422)

    const existing = await Conversation.query()
        .where({ contextType, contextId })
        .scope('withCounts', userId)
        .first()
    if (existing) return existing

    // A fresh thread has no messages yet; the scope wouldn't run on the insert.
    const created = await new Conversation().fill({ contextType, contextId, clientId, creatorId }).save()

    return created
}

/** Find-or-create the thread for an order (its client and assigned creator). */
export async function orderConversation (order: Job, userId: string): Promise<Conversation> {
    const clientProfile = order.clientId ? await ClientProfile.query().find(order.clientId) : null
    const creatorProfile = order.creatorId ? await CreatorProfile.query().find(order.creatorId) : null

    return findOrCreate('order', order.id, clientProfile?.userId ?? null, creatorProfile?.userId ?? null, userId)
}

/** Find-or-create the pre-acceptance thread for a bid (post owner and bidder). */
export async function bidConversation (bid: Bid, userId: string): Promise<Conversation> {
    const post = await SewRequest.query().find(bid.postId)
    const creatorProfile = await CreatorProfile.query().find(bid.creatorId)

    return findOrCreate('bid', `${bid.postId}:${bid.creatorId}`, post?.userId ?? null, creatorProfile?.userId ?? null, userId)
}

export type ParticipantRole = 'client' | 'creator'

/** The requester's role on a conversation, or 403 if they are not a participant. */
export function participantRole (conversation: Conversation, userId: string): ParticipantRole {
    if (conversation.clientId === userId) return 'client'
    if (conversation.creatorId === userId) return 'creator'

    throw new RequestException('You are not a participant in this conversation', 403)
}

/**
 * Total unread messages for a user across every thread they participate in — a
 * single aggregate over a messages⋈conversations join (no per-thread rows are
 * loaded). A message is unread when it is from the other party and newer than
 * the user's last-read mark on that thread.
 */
export async function unreadMessageCount (userId: string): Promise<number> {
    const count = await Message.query()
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
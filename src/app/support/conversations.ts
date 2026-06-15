import { Conversation, ConversationContext } from '@app/models/Conversation'

import { Bid } from '@app/models/Bid'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { Job } from '@app/models/Job'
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
    created.setAttribute('unreadCount', 0)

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
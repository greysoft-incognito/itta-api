import { Bid } from '@app/models/Bid'
import { ClientProfile } from '@app/models/ClientProfile'
import { Conversation, ConversationContext } from '@app/models/Conversation'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { Job } from '@app/models/Job'
import { Message } from '@app/models/Message'
import { RequestException } from '@arkstack/common'
import { SewRequest } from '@app/models/SewRequest'

async function findOrCreate (contextType: ConversationContext, contextId: string, clientId: string | null, creatorId: string | null): Promise<Conversation> {
    if (!clientId || !creatorId) throw new RequestException('This conversation is unavailable', 422)

    const existing = await Conversation.query().where({ contextType, contextId }).first()
    if (existing) return existing

    return new Conversation().fill({ contextType, contextId, clientId, creatorId }).save()
}

/** Find-or-create the thread for an order (its client and assigned creator). */
export async function orderConversation (order: Job): Promise<Conversation> {
    const clientProfile = order.clientId ? await ClientProfile.query().find(order.clientId) : null
    const creatorProfile = order.creatorId ? await CreatorProfile.query().find(order.creatorId) : null

    return findOrCreate('order', order.id, clientProfile?.userId ?? null, creatorProfile?.userId ?? null)
}

/** Find-or-create the pre-acceptance thread for a bid (post owner and bidder). */
export async function bidConversation (bid: Bid): Promise<Conversation> {
    const post = await SewRequest.query().find(bid.postId)
    const creatorProfile = await CreatorProfile.query().find(bid.creatorId)

    return findOrCreate('bid', `${bid.postId}:${bid.creatorId}`, post?.userId ?? null, creatorProfile?.userId ?? null)
}

export type ParticipantRole = 'client' | 'creator'

/** The requester's role on a conversation, or 403 if they are not a participant. */
export function participantRole (conversation: Conversation, userId: string): ParticipantRole {
    if (conversation.clientId === userId) return 'client'
    if (conversation.creatorId === userId) return 'creator'

    throw new RequestException('You are not a participant in this conversation', 403)
}

/** Messages in the conversation the given role has not yet read. */
export async function unreadCount (conversation: Conversation, role: ParticipantRole): Promise<number> {
    const lastReadAt = role === 'client' ? conversation.clientLastReadAt : conversation.creatorLastReadAt
    const otherRole: ParticipantRole = role === 'client' ? 'creator' : 'client'

    const messages = (await Message.query().where({ conversationId: conversation.id, fromRole: otherRole }).get()).all()
    if (!lastReadAt) return messages.length

    const threshold = new Date(lastReadAt).getTime()

    return messages.filter(message => new Date(message.createdAt as unknown as string).getTime() > threshold).length
}

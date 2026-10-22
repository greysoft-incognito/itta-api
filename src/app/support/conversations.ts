import { Conversation, ConversationContext } from '@app/models/Conversation'

import { Bid } from '@app/models/Bid'
import { ClientProfile } from '@app/models/ClientProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { Job } from '@app/models/Job'
import { RequestException } from '@arkstack/common'
import { SewRequest } from '@app/models/SewRequest'

async function findOrCreate(
  contextType: ConversationContext,
  contextId: string,
  clientId: string | null,
  providerId: string | null,
  userId: string,
): Promise<Conversation> {
  if (!clientId || !providerId) throw new RequestException('This conversation is unavailable', 422)

  const existing = await Conversation.query()
    .where({ contextType, contextId })
    .scope('withCounts', userId)
    .first()

  if (existing) return existing

  // A fresh thread has no messages yet; the scope wouldn't run on the insert.
  const created = await new Conversation()
    .fill({ contextType, contextId, clientId, providerId })
    .save()

  return created
}

/** Find-or-create the thread for an order (its client and assigned tailor). */
export async function orderConversation(order: Job, userId: string): Promise<Conversation> {
  const clientProfile = order.clientId ? await ClientProfile.query().find(order.clientId) : null
  const tailorProfile = order.providerId ? await TailorProfile.query().find(order.providerId) : null

  return findOrCreate(
    'order',
    order.id,
    clientProfile?.userId ?? null,
    tailorProfile?.userId ?? null,
    userId,
  )
}

/** Find-or-create the pre-acceptance thread for a bid (post owner and bidder). */
export async function bidConversation(bid: Bid, userId: string): Promise<Conversation> {
  const post = await SewRequest.query().find(bid.postId)
  const tailorProfile = await TailorProfile.query().find(bid.providerId)

  return findOrCreate(
    'bid',
    `${bid.postId}:${bid.providerId}`,
    post?.userId ?? null,
    tailorProfile?.userId ?? null,
    userId,
  )
}

export type ParticipantRole = 'client' | 'provider'

/** The requester's role on a conversation, or 403 if they are not a participant. */
export function participantRole(conversation: Conversation, userId: string): ParticipantRole {
  if (conversation.clientId === userId) return 'client'

  if (conversation.providerId === userId) return 'provider'

  throw new RequestException('You are not a participant in this conversation', 403)
}

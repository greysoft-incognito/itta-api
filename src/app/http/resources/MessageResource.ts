import { Resource } from 'resora'

/**
 * MessageResource
 *
 * Mirrors the frontend `Message` contract. `status` is always `delivered` once
 * persisted; per-recipient read state lives on the conversation.
 */
export default class MessageResource extends Resource {
    data () {
        return {
            id: this.id,
            threadId: this.conversationId,
            conversationId: this.conversationId,
            senderId: this.senderId,
            fromRole: this.fromRole,
            body: this.resource.getAttribute?.('body') ?? this.body,
            photoUrls: this.photoUrls ?? [],
            status: 'delivered',
            createdAt: this.createdAt,
        }
    }
}

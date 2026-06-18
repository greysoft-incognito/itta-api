import { Resource } from 'resora'

function read (model: unknown, key: string): unknown {
    const record = model as { getAttribute?: (k: string) => unknown } & Record<string, unknown>

    return record?.getAttribute?.(key) ?? record?.[key]
}

function messageData (message: unknown) {
    // Hydrated attached-photo URLs, falling back to the legacy/seed column.
    const hydrated = read(message, 'photoUrls') as string[] | undefined

    return {
        id: read(message, 'id'),
        party: read(message, 'party'),
        authorId: read(message, 'authorId'),
        authorName: read(message, 'authorName'),
        body: read(message, 'body'),
        photos: hydrated && hydrated.length ? hydrated : (read(message, 'photos') ?? []),
        at: read(message, 'createdAt') ?? null,
        statusChange: read(message, 'statusChange') ?? null,
    }
}

/**
 * DisputeResource
 *
 * Mirrors the frontend `Dispute` contract, including its message thread.
 */
export default class DisputeResource extends Resource {
    data () {
        const messages = (this.resource.getAttribute?.('messages') ?? []) as unknown[]

        return {
            id: this.id,
            orderId: this.orderId,
            openedBy: this.openedBy,
            openedById: this.openedById,
            category: this.category,
            status: this.status,
            resolution: this.resolution ?? null,
            refundAmount: this.refundAmount ?? null,
            messages: messages.map(messageData),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}

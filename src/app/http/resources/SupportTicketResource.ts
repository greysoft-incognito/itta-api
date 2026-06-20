import { Resource } from 'resora'

function read (model: unknown, key: string): unknown {
    const record = model as { getAttribute?: (k: string) => unknown } & Record<string, unknown>

    return record?.getAttribute?.(key) ?? record?.[key]
}

function userData (user: unknown) {
    if (!user) return null

    return {
        id: read(user, 'id'),
        firstName: read(user, 'firstName') ?? null,
        lastName: read(user, 'lastName') ?? null,
        email: read(user, 'email') ?? null,
    }
}

function messageData (message: unknown) {
    return {
        id: read(message, 'id'),
        authorType: read(message, 'authorType'),
        authorId: read(message, 'authorId') ?? null,
        authorName: read(message, 'authorName') ?? null,
        body: read(message, 'body'),
        at: read(message, 'createdAt') ?? null,
    }
}

/**
 * SupportTicketResource
 *
 * Mirrors the frontend `SupportTicket` contract: kind, the subject/message or
 * rating the user submitted, its tracked status, any admin response, and — when
 * loaded — the submitting user and the follow-up message thread.
 */
export default class SupportTicketResource extends Resource {
    data () {
        const messages = (this.resource.getAttribute?.('messages') ?? []) as unknown[]

        return {
            id: this.id,
            kind: this.kind,
            subject: this.subject ?? null,
            category: this.category ?? null,
            message: this.resource.getAttribute('message'),
            rating: this.rating ?? null,
            status: this.status,
            // `response` is a reserved method on the resource — read the column directly.
            response: this.resource.getAttribute('response') ?? null,
            user: userData(this.resource.getAttribute('user')),
            messages: messages
                .map(messageData)
                .sort((a, b) => new Date(a.at as string).getTime() - new Date(b.at as string).getTime()),
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}

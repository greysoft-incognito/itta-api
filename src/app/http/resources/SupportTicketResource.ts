import { Resource } from 'resora'

/**
 * SupportTicketResource
 *
 * Mirrors the frontend `SupportTicket` contract: kind, the subject/message or
 * rating the user submitted, its tracked status, and any admin response.
 */
export default class SupportTicketResource extends Resource {
    data () {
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
            createdAt: this.createdAt,
            updatedAt: this.updatedAt,
        }
    }
}

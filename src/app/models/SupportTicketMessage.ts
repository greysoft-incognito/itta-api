import { Model } from 'arkormx'

export type SupportMessageAuthor = 'user' | 'admin'

/**
 * SupportTicketMessage
 *
 * One follow-up message in a support-ticket thread, from the user or the
 * support team (admin).
 */
export class SupportTicketMessage extends Model {
    protected static table = 'support_ticket_messages'

    declare id: string
    declare supportTicketId: string
    declare authorType: SupportMessageAuthor
    declare authorId?: string | null
    declare authorName?: string | null
    declare body: string
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        supportTicketId: 'support_ticket_id',
        authorType: 'author_type',
        authorId: 'author_id',
        authorName: 'author_name',
    }
}

import { CastMap, Model } from 'arkormx'

import { SupportTicketMessage } from './SupportTicketMessage'
import { User } from './User'

export type SupportTicketKind = 'question' | 'suggestion' | 'problem' | 'rating'
export type SupportTicketStatus = 'open' | 'in-progress' | 'resolved' | 'closed'

/**
 * SupportTicket
 *
 * A user-submitted support item: a help question, a suggestion, a problem
 * report, or a product rating. Owner-scoped (`userId`), with a tracked `status`
 * an admin moves and an optional admin `response`. Product ratings carry a 1–5
 * `rating`; the other kinds carry a `subject`.
 */
export class SupportTicket extends Model {
    protected static table = 'support_tickets'

    declare id: string
    declare userId: string
    declare kind: SupportTicketKind
    declare subject?: string | null
    declare category?: string | null
    declare message: string
    declare rating?: number | null
    declare status: SupportTicketStatus
    declare response?: string | null
    declare meta?: Record<string, unknown> | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
    }

    protected override casts: CastMap = {
        meta: 'json',
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    messages () {
        return this.hasMany(SupportTicketMessage, 'supportTicketId', 'id')
    }
}

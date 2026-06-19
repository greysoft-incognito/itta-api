import { User } from './User'
import { Model } from 'arkormx'

export type ReportTargetType = 'creator' | 'client' | 'sew-post' | 'review'
export type ReportReason =
    | 'spam' | 'inappropriate' | 'scam' | 'harassment' | 'counterfeit' | 'other'
export type ReportStatus = 'pending' | 'reviewing' | 'actioned' | 'dismissed'

/**
 * Report
 *
 * A user-submitted moderation flag against a target (creator/client profile, sew
 * post, or review). Owner-scoped by `reporterId`; an admin triages `status` and
 * leaves an optional `resolution`. The target is a loose polymorphic reference so
 * a report outlives its target.
 */
export class Report extends Model {
    protected static table = 'reports'

    declare id: string
    declare reporterId: string
    declare targetType: ReportTargetType
    declare targetId: string
    declare reason: ReportReason
    declare details?: string | null
    declare status: ReportStatus
    declare resolution?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        reporterId: 'reporter_id',
        targetType: 'target_type',
        targetId: 'target_id',
    }

    reporter () {
        return this.belongsTo(User, 'reporterId', 'id')
    }
}

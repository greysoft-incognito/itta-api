import { CastMap, Model } from 'arkormx'

export type DisputeParty = 'client' | 'provider' | 'admin'

/**
 * DisputeMessage
 *
 * One message in a dispute thread, from a participant or an admin (an admin
 * message may carry a status change).
 */
export class DisputeMessage extends Model {
    protected static table = 'dispute_messages'

    declare id: string
    declare disputeId: string
    declare party: DisputeParty
    declare authorId: string
    declare authorName: string
    declare body: string
    declare photos?: string[] | null
    declare statusChange?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        disputeId: 'dispute_id',
        authorId: 'author_id',
        authorName: 'author_name',
        statusChange: 'status_change',
    }

    protected override casts: CastMap = {
        photos: 'json',
    }
}

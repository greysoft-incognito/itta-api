import { CastMap, Model } from 'arkormx'

/**
 * OrderMilestone
 *
 * One normalized milestone row for an order ([[Job]]). A milestone is reached
 * once `reachedAt` is set; `note`/`photos` capture the creator's update.
 */
export class OrderMilestone extends Model {
    protected static table = 'order_milestones'

    declare id: string
    declare orderId: string
    declare stage: string
    declare label: string
    declare position: number
    declare reachedAt?: string | null
    declare note?: string | null
    declare photos?: string[] | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        orderId: 'order_id',
        reachedAt: 'reached_at',
    }

    protected override casts: CastMap = {
        photos: 'json',
    }
}

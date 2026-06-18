import { CastMap, Model } from 'arkormx'

/**
 * OrderReview
 *
 * A client's review of a completed order (creator id, rating, body, optional
 * garment tag) plus an optional creator reply. Client identity is snapshotted.
 */
export class OrderReview extends Model {
    protected static table = 'order_reviews'

    declare id: string
    declare orderId: string
    declare creatorId: string
    declare clientName?: string | null
    declare clientInitials?: string | null
    declare rating: number
    declare body: string
    declare garmentTag?: string | null
    declare creatorReply?: string | null
    declare photos?: string[]
    declare createdAt: Date
    declare updatedAt: Date

    protected override casts: CastMap = {
        photos: 'json',
    }

    protected static columns = {
        orderId: 'order_id',
        creatorId: 'creator_id',
        clientName: 'client_name',
        clientInitials: 'client_initials',
        garmentTag: 'garment_tag',
        creatorReply: 'creator_reply',
    }
}

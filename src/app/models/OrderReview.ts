import { Model } from 'arkormx'

/**
 * OrderReview
 *
 * A client's review of a completed order (tailor id, rating, body, optional
 * garment tag) plus an optional tailor reply. Client identity is snapshotted.
 */
export class OrderReview extends Model {
    protected static table = 'order_reviews'

    declare id: string
    declare orderId: string
    declare providerType: string
    declare providerId: string
    declare clientName?: string | null
    declare clientInitials?: string | null
    declare rating: number
    declare body: string
    declare garmentTag?: string | null
    declare providerReply?: string | null
    declare takenDownAt: Date | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        orderId: 'order_id',
        providerType: 'provider_type',
        providerId: 'provider_id',
        clientName: 'client_name',
        clientInitials: 'client_initials',
        garmentTag: 'garment_tag',
        takenDownAt: 'taken_down_at',
        providerReply: 'provider_reply',
    }

    /** The profile being reviewed (TailorProfile today; polymorphic). */
    provider () {
        return this.morphTo('provider', 'providerType', 'providerId')
    }
}

import { CastMap, Model } from 'arkormx'

/**
 * Address
 *
 * A user's shipping / fitting address. One default per user.
 */
export class Address extends Model {
    protected static table = 'addresses'

    declare id: string
    declare userId: string
    declare label?: string | null
    declare recipientName?: string | null
    declare phone?: string | null
    declare line1: string
    declare line2?: string | null
    declare city: string
    declare state: string
    declare country: string
    declare postalCode?: string | null
    /**
     * Optional rider-routing coordinates (§8.z). Nigerian addresses are often
     * descriptive rather than geocodable, so these upgrade a delivery quote
     * from zone banding to a real distance — they are never a requirement.
     */
    declare lat?: number | null
    declare lng?: number | null
    declare isDefault: boolean
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        recipientName: 'recipient_name',
        postalCode: 'postal_code',
        isDefault: 'is_default',
    }

    protected override casts: CastMap = {
        isDefault: 'boolean',
    }
}

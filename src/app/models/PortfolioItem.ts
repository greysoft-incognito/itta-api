import { Model } from 'arkormx'

/**
 * PortfolioItem
 *
 * A piece in a tailor's portfolio (owned by their TailorProfile).
 */
export class PortfolioItem extends Model {
    protected static table = 'portfolio_items'

    declare id: string
    declare providerType: string
    declare providerId: string
    declare swatch?: string | null
    declare imageUrl?: string | null
    declare caption?: string | null
    declare garmentTag?: string | null
    declare position: number
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        providerType: 'provider_type',
        providerId: 'provider_id',
        imageUrl: 'image_url',
        garmentTag: 'garment_tag',
    }

    /** The profile that owns this portfolio piece (TailorProfile today; polymorphic). */
    provider () {
        return this.morphTo('provider', 'providerType', 'providerId')
    }
}

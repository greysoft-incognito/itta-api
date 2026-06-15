import { Model } from 'arkormx'

/**
 * PortfolioItem
 *
 * A piece in a creator's portfolio (owned by their CreatorProfile).
 */
export class PortfolioItem extends Model {
    protected static table = 'portfolio_items'

    declare id: string
    declare creatorId: string
    declare swatch?: string | null
    declare imageUrl?: string | null
    declare caption?: string | null
    declare garmentTag?: string | null
    declare position: number
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        creatorId: 'creator_id',
        imageUrl: 'image_url',
        garmentTag: 'garment_tag',
    }
}

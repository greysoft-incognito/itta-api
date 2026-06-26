import { Resource } from 'resora'

/**
 * PortfolioResource
 *
 * Mirrors the frontend `PortfolioItem` contract (`postedAt` is the created time).
 */
export default class PortfolioResource extends Resource {
    data () {
        return {
            id: this.id,
            providerId: this.providerId,
            swatch: this.swatch ?? null,
            imageUrl: this.imageUrl ?? null,
            caption: this.caption ?? null,
            garmentTag: this.garmentTag ?? null,
            position: Number(this.position ?? 0),
            postedAt: this.createdAt,
        }
    }
}

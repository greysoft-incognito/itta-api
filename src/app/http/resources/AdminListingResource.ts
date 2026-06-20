import { Resource } from 'resora'

/** A marketplace listing as seen in admin oversight (any seller, any state). */
export default class AdminListingResource extends Resource {
    data () {
        return {
            id: this.id,
            name: this.name,
            kind: this.kind,
            category: this.category ?? null,
            sellerId: this.userId,
            price: Number(this.price ?? 0),
            soldCount: Number(this.soldCount ?? 0),
            takenDownAt: this.takenDownAt ?? null,
        }
    }
}

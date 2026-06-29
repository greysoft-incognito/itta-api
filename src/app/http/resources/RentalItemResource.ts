import { Resource } from 'resora'

/**
 * RentalItemResource — mirrors the frontend `RentalItem` contract. `bookedWindows`
 * is only attached on the detail endpoint (derived from active bookings); the
 * browse list omits it.
 */
export default class RentalItemResource extends Resource {
    data () {
        const bookedWindows = this.resource.getAttribute?.('bookedWindows') as unknown

        return {
            id: this.id,
            fashionId: this.fashionId,
            name: this.name,
            description: this.description,
            category: this.category,
            swatch: this.swatch,
            imageUrl: this.imageUrl ?? undefined,
            images: this.images ?? undefined,
            pricePerDay: Number(this.pricePerDay ?? 0),
            deposit: Number(this.deposit ?? 0),
            minDays: Number(this.minDays ?? 1),
            maxDays: Number(this.maxDays ?? 7),
            sellerId: this.sellerId,
            sellerName: this.sellerName,
            sellerLocation: this.sellerLocation ?? undefined,
            rating: this.rating ?? undefined,
            reviewCount: Number(this.reviewCount ?? 0),
            bookedWindows: Array.isArray(bookedWindows) ? bookedWindows : undefined,
        }
    }
}

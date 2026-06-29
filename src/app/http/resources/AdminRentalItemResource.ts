import { Resource } from 'resora'

/**
 * AdminRentalItemResource — a rental item for the operator dashboard: catalog
 * fields plus moderation state (`published`) and seller identity. `bookings` +
 * `bookedWindows` are attached on the detail surface only.
 */
export default class AdminRentalItemResource extends Resource {
    data () {
        const bookings = this.resource.getAttribute?.('bookings') as unknown
        const bookedWindows = this.resource.getAttribute?.('bookedWindows') as unknown
        const bookingCount = this.resource.getAttribute?.('bookingCount') as unknown

        return {
            id: this.id,
            fashionId: this.fashionId,
            name: this.name,
            description: this.description,
            category: this.category,
            swatch: this.swatch,
            imageUrl: this.imageUrl ?? undefined,
            pricePerDay: Number(this.pricePerDay ?? 0),
            deposit: Number(this.deposit ?? 0),
            minDays: Number(this.minDays ?? 1),
            maxDays: Number(this.maxDays ?? 7),
            sellerId: this.sellerId,
            sellerName: this.sellerName,
            sellerLocation: this.sellerLocation ?? undefined,
            rating: this.rating ?? undefined,
            reviewCount: Number(this.reviewCount ?? 0),
            published: Boolean(this.published),
            bookingCount: bookingCount != null ? Number(bookingCount) : undefined,
            bookedWindows: Array.isArray(bookedWindows) ? bookedWindows : undefined,
            bookings: Array.isArray(bookings) ? bookings : undefined,
            createdAt: this.createdAt,
        }
    }
}

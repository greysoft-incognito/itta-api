import { Resource } from 'resora'

/**
 * RentalResource — mirrors the frontend `Rental` booking contract. Snapshot +
 * money fields are normalised so the page can rely on shape.
 */
export default class RentalResource extends Resource {
    data () {
        const snapshot = (this.itemSnapshot ?? {}) as Record<string, unknown>

        return {
            id: this.id,
            fashionId: this.fashionId,
            itemId: this.itemId,
            clientId: this.clientId,
            sellerId: this.sellerId,
            itemSnapshot: {
                name: snapshot.name ?? '',
                swatch: snapshot.swatch ?? 'linear-gradient(135deg, #f4f1ea, #ebe6da)',
                imageUrl: snapshot.imageUrl ?? undefined,
                pricePerDay: Number(snapshot.pricePerDay ?? 0),
                deposit: Number(snapshot.deposit ?? 0),
                category: snapshot.category ?? 'accessory',
            },
            startDate: this.startDate,
            endDate: this.endDate,
            rentalFee: Number(this.rentalFee ?? 0),
            deposit: Number(this.deposit ?? 0),
            total: Number(this.total ?? 0),
            status: this.status,
            paymentReference: this.paymentReference ?? undefined,
            termsVersion: this.termsVersion ?? undefined,
            termsAcceptedAt: this.termsAcceptedAt ?? undefined,
            collectedAt: this.collectedAt ?? undefined,
            returnedAt: this.returnedAt ?? undefined,
            damageClaim: this.damageClaim ?? undefined,
            damageDispute: this.damageDispute ?? undefined,
            disputeId: this.disputeId ?? undefined,
            createdAt: this.createdAt,
        }
    }
}

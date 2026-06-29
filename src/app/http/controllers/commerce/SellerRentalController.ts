import { BaseController } from '@controllers/BaseController'
import { Rental } from '@app/models/Rental'
import { RentalItem } from '@app/models/RentalItem'
import RentalCollection from '../../resources/RentalCollection'
import RentalItemCollection from '../../resources/RentalItemCollection'
import RentalItemResource from '../../resources/RentalItemResource'
import RentalResource from '../../resources/RentalResource'
import { RequestException } from '@arkstack/common'
import { SellerProfile } from '@app/models/SellerProfile'
import { User } from '@app/models/User'
import { openDamageClaim, markCleanReturn, rentalFashionId, transition } from '@app/support/rentals'

const CATEGORIES = ['dress', 'suit', 'traditional', 'jewelry', 'shoes', 'bag', 'accessory']

/**
 * SellerRentalController
 *
 * The seller's side of rentals: list/create/update/delete their rental items and
 * manage the bookings against them — mark collected/returned and resolve a
 * return (clean refund or damage claim). Seller-role gated upstream.
 */
export default class SellerRentalController extends BaseController {
    /** GET /me/seller/rental-items — the seller's listed items. */
    async items () {
        const items = (await RentalItem.query()
            .where({ sellerId: this.userId() })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .get()).all()

        return new RentalItemCollection(items).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** POST /me/seller/rental-items — list a new item for rent. */
    async store () {
        const data = await this.itemInput(true)
        const { sellerName, sellerLocation } = await this.sellerIdentity()

        const item = await new RentalItem().fill({
            ...data,
            fashionId: rentalFashionId('RNT'),
            sellerId: this.userId(),
            sellerName,
            sellerLocation,
            published: true,
        }).save()

        return new RentalItemResource(item)
            .additional({ status: 'success', message: 'Rental item listed', code: 201 })
            .response().setStatusCode(201)
    }

    /** GET /me/seller/rental-items/:rental — one item the seller owns. */
    async showItem () {
        const item = await this.ownedItem()

        return new RentalItemResource(item).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** PATCH /me/seller/rental-items/:rental — edit a listing. */
    async update () {
        const item = await this.ownedItem()
        await item.fill(await this.itemInput(false)).save()

        return new RentalItemResource(item).additional({ status: 'success', message: 'Rental item updated', code: 200 })
    }

    /** DELETE /me/seller/rental-items/:rental — delist (rejects with active bookings). */
    async destroy () {
        const item = await this.ownedItem()

        const active = await Rental.query()
            .where({ itemId: item.id })
            .whereIn('status', ['confirmed', 'collected', 'overdue'])
            .count()
        if (Number(active) > 0) throw new RequestException('Cannot delete — this item has active bookings', 409)

        await item.delete()

        return { status: 'success', message: 'Rental item deleted', code: 200, data: { id: item.id } }
    }

    /** GET /me/seller/rental-bookings — bookings against the seller's items. */
    async bookings () {
        const rentals = (await Rental.query()
            .where({ sellerId: this.userId() })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .get()).all()

        return new RentalCollection(rentals).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** GET /me/seller/rental-items/:rental/bookings — bookings for one item. */
    async itemBookings () {
        const item = await this.ownedItem()
        const rentals = (await Rental.query()
            .where({ itemId: item.id })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .get()).all()

        return new RentalCollection(rentals).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** POST /me/seller/rental-bookings/:rental/collect — renter has picked up. */
    async collect () {
        const rental = await this.ownedBooking()
        if (rental.status !== 'confirmed') throw new RequestException('Only a confirmed booking can be collected', 422)

        return new RentalResource(await transition(rental, 'collected'))
            .additional({ status: 'success', message: 'Marked as collected', code: 200 })
    }

    /** POST /me/seller/rental-bookings/:rental/return — item is back. */
    async markReturned () {
        const rental = await this.ownedBooking()
        if (rental.status !== 'collected' && rental.status !== 'overdue') {
            throw new RequestException('Only a collected booking can be returned', 422)
        }

        return new RentalResource(await transition(rental, 'returned'))
            .additional({ status: 'success', message: 'Marked as returned', code: 200 })
    }

    /** POST /me/seller/rental-bookings/:rental/clean-return — refund the deposit, close. */
    async cleanReturn () {
        const rental = await this.ownedBooking()
        if (rental.status !== 'returned' && rental.status !== 'inspecting') {
            throw new RequestException('Resolve only a returned booking', 422)
        }

        return new RentalResource(await markCleanReturn(rental))
            .additional({ status: 'success', message: 'Clean return logged; deposit refunded', code: 200 })
    }

    /** POST /me/seller/rental-bookings/:rental/damage-claim — open a deposit claim. */
    async damageClaim () {
        const data = await this.validate({
            amount: ['required', 'integer', 'min:1'],
            reason: ['required', 'string', 'min:5'],
        })
        const body = this.body as { photoUrls?: unknown, sellerNotes?: unknown }
        const rental = await this.ownedBooking()
        if (rental.status !== 'returned' && rental.status !== 'inspecting') {
            throw new RequestException('Resolve only a returned booking', 422)
        }

        const updated = await openDamageClaim(rental, {
            amount: Number(data.amount),
            reason: String(data.reason),
            photoUrls: Array.isArray(body.photoUrls) ? (body.photoUrls as string[]) : [],
            openedAt: new Date().toISOString(),
            sellerNotes: body.sellerNotes != null ? String(body.sellerNotes) : undefined,
        })

        return new RentalResource(updated).additional({ status: 'success', message: 'Damage claim opened', code: 200 })
    }

    /** Validated, normalised item attributes. Required fields enforced on create. */
    private async itemInput (creating: boolean): Promise<Record<string, unknown>> {
        const data = await this.validate({
            name: [creating ? 'required' : 'nullable', 'string'],
            description: [creating ? 'required' : 'nullable', 'string'],
            category: [creating ? 'required' : 'nullable', 'string', `in:${CATEGORIES.join(',')}`],
            pricePerDay: [creating ? 'required' : 'nullable', 'integer', 'min:1'],
            deposit: [creating ? 'required' : 'nullable', 'integer', 'min:0'],
            minDays: ['nullable', 'integer', 'min:1'],
            maxDays: ['nullable', 'integer', 'min:1'],
            swatch: ['nullable', 'string'],
            imageUrl: ['nullable', 'string'],
        })
        const body = this.body as { images?: unknown }

        const out: Record<string, unknown> = {}
        for (const [k, v] of Object.entries(data)) if (v != null) out[k] = v
        if (Array.isArray(body.images)) out.images = body.images

        return out
    }

    /** The seller's display identity for item snapshots. */
    private async sellerIdentity (): Promise<{ sellerName: string, sellerLocation: string | null }> {
        const profile = await SellerProfile.query().where({ userId: this.userId() }).first()
        if (profile) {
            return { sellerName: String(profile.businessName ?? 'Seller'), sellerLocation: profile.location ?? null }
        }
        const user = await User.query().find(this.userId())
        const name = user ? String(user.getAttribute('name') ?? user.getAttribute('firstName') ?? 'Seller') : 'Seller'

        return { sellerName: name, sellerLocation: null }
    }

    private async ownedItem (): Promise<RentalItem> {
        const item = await RentalItem.query().where({ id: String(this.params.rental) }).first()
        if (!item) throw new RequestException('Rental item not found', 404)
        if (item.sellerId !== this.userId()) throw new RequestException('This is not your item', 403)

        return item
    }

    private async ownedBooking (): Promise<Rental> {
        const rental = await Rental.query().where({ id: String(this.params.rental) }).first()
        if (!rental) throw new RequestException('Rental not found', 404)
        if (rental.sellerId !== this.userId()) throw new RequestException('This is not a booking on your item', 403)

        return rental
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}

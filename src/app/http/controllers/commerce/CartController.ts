import { listableFor, stockOf } from 'src/app/support/checkout'

import { BaseController } from '@controllers/BaseController'
import { CartItem } from '@app/models/CartItem'
import { MarketListing } from '@app/models/MarketListing'
import { RequestException } from '@arkstack/common'

/** Stable key for a variant object so the same listing in two variants is two lines. */
function variantKeyOf (variant: unknown): string {
    if (!variant || typeof variant !== 'object') return ''
    const obj = variant as Record<string, unknown>

    return Object.keys(obj).sort().map(key => `${key}:${String(obj[key])}`).join('|')
}

/**
 * CartController
 *
 * The user's persistent marketplace cart. Lines are unique per
 * (user, listing, variant); re-adding increments quantity. Reads resolve the
 * listing's current price + stock so the cart reflects live availability, and
 * `subtotal` is computed server-side. Checkout stays on `POST /checkout`.
 */
export default class CartController extends BaseController {
    /** GET /me/cart — the user's cart with live pricing/availability. */
    async show () {
        return this.cartResponse('OK')
    }

    /** POST /me/cart/items — add a listing (increments if already present). */
    async addItem () {
        const userId = this.ctx.req.user!.id
        const data = await this.validate({
            listingId: ['required', 'string'],
            quantity: ['nullable', 'integer'],
        })
        const variant = (this.body as { variant?: Record<string, unknown> | null }).variant ?? null
        const quantity = Math.max(1, Math.trunc(Number(data.quantity ?? 1)))

        const listing = await MarketListing.query().find(String(data.listingId))
        if (!listing || listing.takenDownAt) throw new RequestException('This product is unavailable', 422)

        const variantKey = variantKeyOf(variant)
        const existing = await CartItem.query()
            .where({ userId, marketListingId: listing.id, variantKey })
            .first()

        if (existing) {
            await existing.fill({ quantity: existing.quantity + quantity }).save()
        } else {
            await new CartItem().fill({
                userId,
                marketListingId: listing.id,
                variant,
                variantKey,
                quantity,
            }).save()
        }

        return this.cartResponse('Added to cart', 201)
    }

    /** PATCH /me/cart/items/:item — set quantity (0 or less removes the line). */
    async updateItem () {
        const item = await this.ownedItem()
        const data = await this.validate({ quantity: ['required', 'integer'] })
        const quantity = Math.trunc(Number(data.quantity))

        if (quantity <= 0) {
            await item.delete()
        } else {
            await item.fill({ quantity }).save()
        }

        return this.cartResponse('Cart updated')
    }

    /** DELETE /me/cart/items/:item — remove a line. */
    async removeItem () {
        const item = await this.ownedItem()
        await item.delete()

        return this.cartResponse('Removed from cart')
    }

    /** DELETE /me/cart — empty the cart. */
    async clear () {
        // arkormx `.delete()` removes only the first match, so delete each row.
        const items = (await CartItem.query().where({ userId: this.ctx.req.user!.id }).get()).all()
        for (const item of items) await item.delete()

        return this.cartResponse('Cart cleared')
    }

    /** Resolve a cart item that belongs to the caller, or 404. */
    private async ownedItem (): Promise<CartItem> {
        const userId = this.ctx.req.user!.id
        const item = await CartItem.query().where({ id: String(this.params.item), userId }).first()
        if (!item) throw new RequestException('Cart item not found', 404)

        return item
    }

    /** Build the standard cart payload: live lines + subtotal + count. */
    private async cartResponse (message: string, code = 200) {
        const userId = this.ctx.req.user!.id
        const items = (await CartItem.query().where({ userId }).with('listing').orderBy({ createdAt: 'asc' }).get()).all()

        const lines = []
        let subtotal = 0
        let count = 0
        for (const item of items) {
            const listing = item.getAttribute('listing') as MarketListing | null
            const stock = listing ? stockOf(await listableFor(listing)) : null
            const available = Boolean(listing) && !listing!.takenDownAt && (stock == null || stock >= item.quantity)
            const price = Number(listing?.price ?? 0)
            const lineTotal = price * item.quantity

            if (available) {
                subtotal += lineTotal
                count += item.quantity
            }

            lines.push({
                id: item.id,
                listingId: item.marketListingId,
                quantity: item.quantity,
                variant: item.variant ?? null,
                name: listing?.name ?? null,
                price,
                kind: listing?.kind ?? null,
                sellerLocation: listing?.sellerLocation ?? null,
                available,
                stock,
                lineTotal,
            })
        }

        return { status: 'success', message, code, data: { items: lines, subtotal, count } }
    }
}

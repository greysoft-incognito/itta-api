import { Accessory } from '@app/models/Accessory'
import { Fabric } from '@app/models/Fabric'
import { MarketListing } from '@app/models/MarketListing'
import { Model } from 'arkormx'
import { ReadyMadeProduct } from '@app/models/ReadyMadeProduct'

/**
 * Per-kind detail models a marketplace listing can point at. The concrete classes
 * mix in traits via `use(...)`, whose result isn't structurally `typeof Model`, so
 * the map is cast — at runtime each is a full Model.
 */
export const LISTABLE_MODELS = {
    ReadyMadeProduct,
    Fabric,
    Accessory,
} as unknown as Record<string, typeof Model>

/** Resolve a listing's per-kind detail record (the stock/inventory owner). */
export async function listableFor (listing: MarketListing): Promise<Model | null> {
    const ModelClass = LISTABLE_MODELS[listing.listableType]

    return ModelClass ? ModelClass.query().find(listing.listableId) : null
}

/** The primary image of a listable (its `imageUrl`, or the first of `images`). */
export function listableImage (listable: Model | null): string | null {
    if (!listable) return null
    const single = listable.getAttribute('imageUrl') as string | null | undefined
    if (single) return single
    const images = listable.getAttribute('images') as string[] | null | undefined

    return Array.isArray(images) && images.length ? images[0] : null
}

/** Available stock for a detail record, or null when stock is untracked (unlimited). */
export function stockOf (listable: Model | null): number | null {
    const stock = listable?.getAttribute('stock')

    return typeof stock === 'number' ? stock : null
}

/**
 * Record a sale: increment sold counts and, when stock is tracked, decrement it
 * (clamped at 0). Mirrors the count onto the denormalized listing.
 */
export async function recordSale (listing: MarketListing, quantity: number): Promise<void> {
    const listable = await listableFor(listing)
    if (listable) {
        const stock = stockOf(listable)
        const sold = Number(listable.getAttribute('soldCount') ?? 0)
        await listable.fill({
            soldCount: sold + quantity,
            ...(stock != null ? { stock: Math.max(0, stock - quantity) } : {}),
        } as never).save()
    }

    await listing.fill({ soldCount: Number(listing.soldCount ?? 0) + quantity }).save()
}

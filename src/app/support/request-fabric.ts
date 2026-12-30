import { listableFor, listableImage, stockOf } from './checkout'

import { MarketListing } from '@app/models/MarketListing'
import { RequestException } from '@arkstack/common'
import type { RequestFabricSnapshot } from '@app/models/DirectSewRequest'

const MAX_QUANTITY = 1000

/**
 * RequestFabric
 *
 * Turns the marketplace fabric a client picked for a sew request into the
 * snapshot stored on the request.
 */
export class RequestFabric {
  static async pick(input: Record<string, unknown>): Promise<RequestFabricSnapshot> {
    const listingId = String(input.listingId ?? '')
    const listing = listingId
      ? await MarketListing.query()
          .scope('discoverable')
          .where({ id: listingId, kind: 'fabric' })
          .first()
      : null

    if (!listing) throw new RequestException('The selected fabric is unavailable', 422)

    const quantity = Number(input.quantity ?? 1)

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > MAX_QUANTITY) {
      throw new RequestException(`fabric.quantity must be between 1 and ${MAX_QUANTITY}`, 422)
    }

    const fabric = await listableFor(listing)
    const stock = stockOf(fabric)

    if (stock != null && stock < quantity) {
      throw new RequestException(`${listing.name} only has ${stock} left in stock`, 422)
    }

    return {
      listingId: listing.id,
      name: listing.name,
      imageUrl: listableImage(fabric),
      unitPrice: Number(listing.price ?? 0),
      unit: (fabric?.getAttribute('unit') as string | null) ?? null,
      quantity,
      variant: this.variant(
        (fabric?.getAttribute('colorVariants') ?? []) as Record<string, unknown>[],
        input.variantId,
      ),
    }
  }

  /** The chosen colour variant, or null when none was chosen. */
  private static variant(
    variants: Record<string, unknown>[],
    variantId: unknown,
  ): RequestFabricSnapshot['variant'] {
    if (!variantId) return null

    const variant = variants.find(({ id }) => id === variantId)

    if (!variant) throw new RequestException('The selected fabric colour is unavailable', 422)

    return { id: String(variant.id), label: String(variant.label ?? '') }
  }
}

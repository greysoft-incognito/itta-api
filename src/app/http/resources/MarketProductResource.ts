import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * MarketProductResource
 *
 * Maps a MarketListing (with its loaded per-kind `listable` detail and `user`
 * seller) into the unified `MarketProduct` contract in itta/src/types/domain.ts.
 * `id` is the listing id, so `GET /marketplace/:id` resolves the same value.
 */
export default class MarketProductResource extends Resource {
  private listable() {
    return this.resource.getAttribute?.('listable') ?? {}
  }

  private attr(key: string): any {
    const listable = this.listable()

    return typeof listable?.getAttribute === 'function'
      ? listable.getAttribute(key)
      : listable?.[key]
  }

  data() {
    const kind = this.kind
    const seller = this.resource.getAttribute?.('user')
    const sellerProfile = seller?.getAttribute?.('sellerProfile')
    const price = kind === 'fabric' ? this.attr('pricePerUnit') : this.attr('price')
    const variants = kind === 'fabric' ? this.attr('colorVariants') : this.attr('variants')

    return {
      id: this.id,
      fashionId: resolveFashionId(this.attr('fashionId')),
      kind,
      category: this.attr('category') ?? null,
      // targetGender lives on the listing index (not the per-kind detail).
      targetGender: this.targetGender ?? null,
      name: this.attr('name') ?? null,
      price: price ?? null,
      unit: kind === 'fabric' ? (this.attr('unit') ?? null) : null,
      sizes: this.attr('sizes') ?? [],
      swatch: this.attr('swatch') ?? null,
      imageUrl: this.attr('imageUrl') ?? null,
      images: this.attr('images') ?? [],
      variants: variants ?? [],
      // Seller-profile id, the key `/sellers/:id` and `/marketplace?sellerId=` expect.
      sellerId: sellerProfile?.getAttribute?.('id') ?? null,
      sellerUsername: sellerProfile?.getAttribute?.('username') ?? null,
      sellerName: seller?.getAttribute?.('name') ?? seller?.name ?? null,
      sellerLocation: this.attr('sellerLocation') ?? null,
      // Rating, review and sold counts are owned by the listing (reviews
      // and sales aggregate onto it), not the per-kind detail.
      rating: this.rating ?? null,
      reviewCount: Number(this.reviewCount ?? 0),
      soldCount: Number(this.soldCount ?? 0),
      showSocialProof: this.showSocialProof ?? true,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}

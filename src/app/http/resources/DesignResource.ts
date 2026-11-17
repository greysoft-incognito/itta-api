import { Resource } from 'resora'
import { resolveFashionId } from 'src/core/utils'

/**
 * DesignResource
 *
 * Mirrors the frontend `Design` contract in itta/src/types/domain.ts.
 * `audience`, `location`, `category`, `sizes`, and `tag` are additive
 * discovery/filter fields the contract does not define.
 */
export default class DesignResource extends Resource {
  /**
   * Transform the resource into a plain JavaScript object.
   *
   * @memberof DesignResource
   */
  data() {
    // A locked premium design returns a teaser only: the heavy content
    // (full image set, variants, description) is withheld until the viewer
    // has Itta Plus.
    const locked = Boolean(this.locked)

    // The owning tailor's public handle, when `user.tailorProfile` is loaded
    // (detail endpoints) — used to link to `/tailors/@:handle`. Null on list
    // endpoints that don't load the relation.
    const owner = this.resource.getAttribute?.('user') as
      { getAttribute?: (k: string) => any } | undefined
    const tailorProfile = owner?.getAttribute?.('tailorProfile') as
      { getAttribute?: (k: string) => any; username?: string } | undefined
    const tailorUsername = (tailorProfile?.getAttribute?.('username') ??
      tailorProfile?.username ??
      null) as string | null

    return {
      id: this.id,
      fashionId: resolveFashionId(this.resource.getAttribute?.('fashionId') ?? this.fashionId),
      catalogId: this.catalogId ?? null,
      providerId: this.userId,
      tailorUsername,
      providerName: this.designerName ?? null,
      title: this.title,
      price: this.price,
      rating: this.rating ?? null,
      reviewCount: Number(this.reviewCount ?? 0),
      soldCount: Number(this.soldCount ?? 0),
      swatch: this.swatch ?? null,
      imageUrl: this.imageUrl ?? null,
      imageRatio: this.imageRatio ?? null,
      // Gallery from media attachments (hydrated by detail endpoints), falling
      // back to the legacy/seed `images` column when none are attached.
      images: locked
        ? []
        : this.attachedMedia().length
          ? this.attachedMedia().map((m) => m.url)
          : (this.images ?? []),
      // The same gallery as { id, url } refs, for the edit screen.
      imageMedia: locked ? [] : this.attachedMedia(),
      variants: locked ? [] : (this.variants ?? []),
      isPremium: Boolean(this.isPremium),
      locked,
      bookmarked: Boolean(this.liked),
      bookmarksCount: Number(this.likesCount ?? 0),
      audience: this.audience ?? null,
      targetGender: this.targetGender ?? null,
      viewCount: Number(this.viewCount ?? 0),
      archived: Boolean(this.archived),
      diaspora: Boolean(this.diaspora),
      season: this.season ?? null,
      // Set by feeds that rank promoted listings first (plan promoted slots).
      promoted: Number(this.resource.getAttribute?.('promoted') ?? 0) > 0,
      location: this.location ?? null,
      category: this.category ?? null,
      sizes: this.sizes ?? [],
      tag: this.tag ?? null,
      description: locked ? null : (this.description ?? null),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }

  /** Hydrated attached-image refs ({ id, url }), or [] to fall back to the column. */
  private attachedMedia(): { id: string; url: string }[] {
    return (
      (this.resource.getAttribute?.('imageMedia') as { id: string; url: string }[] | undefined) ??
      []
    )
  }
}

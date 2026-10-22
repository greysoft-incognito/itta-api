import { CastMap, Model } from 'arkormx'

/** Where a slide goes when tapped. */
export const CAROUSEL_LINK_TYPES = ['collection', 'url', 'none'] as const
export type CarouselLinkType = (typeof CAROUSEL_LINK_TYPES)[number]

/**
 * CarouselSlide
 *
 * One slide of the home hero carousel: a custom image with optional copy and a
 * link (`linkType` collection → `linkTarget` is a collection slug; url →
 * `linkTarget` is an app path or full URL; none → not tappable).
 */
export class CarouselSlide extends Model {
  protected static table = 'carousel_slides'

  declare id: string
  declare title?: string | null
  declare subtitle?: string | null
  declare tagLabel?: string | null
  declare tagTone?: string | null
  declare imageUrl: string
  declare linkType: CarouselLinkType
  declare linkTarget?: string | null
  declare position: number
  declare active: boolean
  declare startsAt?: Date | null
  declare endsAt?: Date | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    tagLabel: 'tag_label',
    tagTone: 'tag_tone',
    imageUrl: 'image_url',
    linkType: 'link_type',
    linkTarget: 'link_target',
    startsAt: 'starts_at',
    endsAt: 'ends_at',
  }

  protected override casts: CastMap = {
    active: 'boolean',
  }

  /** The in-app path or URL a tap opens, or null when the slide isn't linked. */
  href(): string | null {
    if (this.linkType === 'collection' && this.linkTarget) return `/c/${this.linkTarget}`

    if (this.linkType === 'url' && this.linkTarget) return this.linkTarget

    return null
  }
}

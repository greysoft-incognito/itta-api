import { CarouselSlide } from 'src/app/models/CarouselSlide'
import { Resource } from 'resora'

/**
 * CarouselSlideResource
 *
 * A home carousel slide. `href` is the resolved destination (a collection's
 * `/c/:slug`, the configured path / URL, or null); `linkType`/`linkTarget`
 * carry the raw link for the admin editor.
 */
export default class CarouselSlideResource extends Resource {
  data() {
    const slide = this.resource as CarouselSlide

    return {
      id: this.id,
      title: this.title ?? null,
      subtitle: this.subtitle ?? null,
      tagLabel: this.tagLabel ?? null,
      tagTone: this.tagTone ?? null,
      imageUrl: this.imageUrl,
      linkType: this.linkType ?? 'none',
      linkTarget: this.linkTarget ?? null,
      href: slide.href(),
      position: Number(this.position ?? 0),
      active: Boolean(this.active),
      startsAt: this.startsAt ?? null,
      endsAt: this.endsAt ?? null,
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}

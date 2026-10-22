import { CarouselSlide } from 'src/app/models/CarouselSlide'
import { Resource } from 'resora'

/**
 * CarouselSlideResource
 *
 * A home carousel slide. `imageUrl` is a freshly signed URL for the slide's
 * image (eager-load `imageMedia`); the bucket is private, so a stored URL
 * wouldn't load. `href` is the resolved destination (a collection's
 * `/c/:slug`, the configured path / URL, or null); `linkType`/`linkTarget`
 * carry the raw link for the admin editor.
 */
export default class CarouselSlideResource extends Resource {
  async data() {
    const slide = this.resource as CarouselSlide
    const media = slide.getAttribute('imageMedia')

    return {
      id: this.id,
      title: this.whenNotNull(this.title),
      subtitle: this.whenNotNull(this.subtitle),
      tagLabel: this.whenNotNull(this.tagLabel),
      tagTone: this.whenNotNull(this.tagTone),
      imageMediaId: this.imageMediaId,
      imageUrl: await this.when(media, async () => await media!.resolveUrl()),
      linkType: this.linkType ?? 'none',
      linkTarget: this.whenNotNull(this.linkTarget),
      href: slide.href(),
      position: Number(this.position ?? 0),
      active: Boolean(this.active),
      startsAt: this.whenNotNull(this.startsAt),
      endsAt: this.whenNotNull(this.endsAt),
      createdAt: this.createdAt,
      updatedAt: this.updatedAt,
    }
  }
}

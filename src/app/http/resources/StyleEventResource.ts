import { Resource, ResourceData } from 'resora'
import StyleEventStyleResource from './StyleEventStyleResource'

/**
 * StyleEventResource
 *
 * A Style Day event, mirroring the frontend `StyleEvent`, with its derived
 * `status` and its styles in display order.
 */
export default class StyleEventResource extends Resource {
  async data() {
    const styles = this.resource.getAttribute?.('styles') as
      { all?: () => ResourceData[] } | undefined

    return {
      id: this.id,
      title: this.title,
      tagline: this.tagline ?? undefined,
      template: this.template,
      startsAt: this.startsAt,
      endsAt: this.endsAt,
      published: Boolean(this.published),
      status: this.resource.status(),
      styles: await Promise.all(
        (styles?.all?.() ?? []).map((style) => new StyleEventStyleResource(style).data()),
      ),
    }
  }
}

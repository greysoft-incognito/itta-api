import { Model } from 'arkormx'
import { RequestException } from '@arkstack/common'

import { Design } from './Design'
import { StyleEvent } from './StyleEvent'
import { StyleEventParticipant } from './StyleEventParticipant'

export interface StyleEventOrderReference {
  eventId: string
  styleId: string
  eventTitle: string
  styleTitle: string
  eventPrice: number
}

/**
 * StyleEventStyle
 *
 * One discounted style of a Style Day event: the design it was picked from,
 * its normal and event prices, and the tailors who sew it at the event price.
 */
export class StyleEventStyle extends Model {
  protected static table = 'style_event_styles'

  declare id: string
  declare styleEventId: string
  declare designId: string | null
  declare fashionId: string | null
  declare title: string
  declare imageUrl: string
  declare originalPrice: number
  declare eventPrice: number
  declare position: number
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    styleEventId: 'style_event_id',
    designId: 'design_id',
    fashionId: 'fashion_id',
    imageUrl: 'image_url',
    originalPrice: 'original_price',
    eventPrice: 'event_price',
  }

  event() {
    return this.belongsTo(StyleEvent, 'styleEventId', 'id')
  }

  design() {
    return this.belongsTo(Design, 'designId', 'id')
  }

  participants() {
    return this.hasMany(StyleEventParticipant, 'styleEventStyleId', 'id')
  }

  /** A style of the given event, with the event loaded, or null. */
  static async ofEvent(eventId: string, styleId: string): Promise<StyleEventStyle | null> {
    const style = await StyleEventStyle.query()
      .where({ id: styleId, styleEventId: eventId })
      .with('event')
      .first()

    return style ?? null
  }

  /**
   * The style a sew request orders at its event price. The event must be live
   * and the tailor must be one of the style's participants.
   */
  static async forOrder(
    eventId: string,
    styleId: string,
    tailorProfileId: string,
  ): Promise<StyleEventStyle> {
    const style = await StyleEventStyle.ofEvent(eventId, styleId)
    const event = style?.getAttribute('event') as StyleEvent | null | undefined

    if (!style || !event?.isLive()) {
      throw new RequestException('This Style Day offer is no longer available', 422)
    }

    if (!(await style.hasParticipant(tailorProfileId))) {
      throw new RequestException('This tailor is not sewing this style for the event', 422)
    }

    return style
  }

  async hasParticipant(tailorProfileId: string): Promise<boolean> {
    const row = await StyleEventParticipant.query()
      .where({ styleEventStyleId: this.id, tailorProfileId })
      .first()

    return Boolean(row)
  }

  /** What a sew request stores about the offer it was ordered from. */
  orderReference(): StyleEventOrderReference {
    const event = this.getAttribute('event') as StyleEvent

    return {
      eventId: this.styleEventId,
      styleId: this.id,
      eventTitle: event.title,
      styleTitle: this.title,
      eventPrice: Number(this.eventPrice),
    }
  }
}

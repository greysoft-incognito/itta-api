import { CastMap, Model, QueryBuilder } from 'arkormx'

import { StyleEventStyle } from './StyleEventStyle'

export const STYLE_EVENT_TEMPLATES = ['indigo', 'midnight', 'gold'] as const
export type StyleEventTemplate = (typeof STYLE_EVENT_TEMPLATES)[number]
export type StyleEventStatus = 'draft' | 'scheduled' | 'live' | 'ended'

export interface StyleEventStyleInput {
  id?: string
  designId?: string | null
  fashionId?: string | null
  title: string
  imageUrl: string
  originalPrice: number
  eventPrice: number
}

/**
 * StyleEvent
 *
 * A Style Day: an admin-posted window during which its styles sell at an event
 * price, sewn by the tailors who opt in.
 */
export class StyleEvent extends Model {
  protected static table = 'style_events'

  declare id: string
  declare title: string
  declare tagline: string | null
  declare template: StyleEventTemplate
  declare startsAt: Date
  declare endsAt: Date
  declare published: boolean
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    startsAt: 'starts_at',
    endsAt: 'ends_at',
  }

  protected override casts: CastMap = {
    published: 'boolean',
  }

  /** Eager-load map for the styles in display order with their participant counts. */
  static readonly withStyles = {
    styles: (query: QueryBuilder<StyleEventStyle>) =>
      query.withCount('participants as participantCount').orderBy({ position: 'asc' }),
  }

  styles() {
    return this.hasMany(StyleEventStyle, 'styleEventId', 'id')
  }

  /** Published events whose window contains the given moment. */
  static live(at: Date = new Date()): QueryBuilder<StyleEvent> {
    return StyleEvent.query()
      .where({ published: true })
      .where('startsAt', '<=', at)
      .where('endsAt', '>', at)
  }

  status(at: Date = new Date()): StyleEventStatus {
    if (!this.published) return 'draft'

    if (new Date(this.startsAt) > at) return 'scheduled'

    return new Date(this.endsAt) > at ? 'live' : 'ended'
  }

  isLive(at: Date = new Date()): boolean {
    return this.status(at) === 'live'
  }

  /**
   * Replace the event's styles in the given order. A style sent with one of
   * this event's ids is updated and keeps its participants; any style left out
   * is removed along with them.
   */
  async syncStyles(inputs: StyleEventStyleInput[]): Promise<void> {
    const existing = (await StyleEventStyle.query().where({ styleEventId: this.id }).get()).all()
    const kept = new Set<string>()

    for (const [position, input] of inputs.entries()) {
      const { id, ...attributes } = input
      const current = id ? existing.find((style) => style.id === id) : undefined
      const style = current ?? new StyleEventStyle().fill({ styleEventId: this.id })

      await style
        .fill({
          ...attributes,
          designId: attributes.designId ?? null,
          fashionId: attributes.fashionId ?? null,
          position,
        })
        .save()
      kept.add(style.id)
    }

    const removed = existing.filter((style) => !kept.has(style.id)).map((style) => style.id)

    if (removed.length) await StyleEventStyle.query().whereIn('id', removed).delete()
  }
}

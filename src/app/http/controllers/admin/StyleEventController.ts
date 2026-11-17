import { RequestException, perPage } from '@arkstack/common'
import { STYLE_EVENT_TEMPLATES, StyleEvent, StyleEventStyleInput } from '@app/models/StyleEvent'

import { BaseController } from '@controllers/BaseController'
import { Design } from '@app/models/Design'
import { GenericResource } from 'resora'
import StyleEventCollection from 'src/app/http/resources/StyleEventCollection'
import StyleEventResource from 'src/app/http/resources/StyleEventResource'
import { recordAdminAction } from '@app/support/admin-audit'

/**
 * Admin/StyleEventController
 *
 * Style Day management: list, inspect, create, replace and delete events with
 * their styles. Gated upstream by `marketplace.manage` and audited.
 */
export default class AdminStyleEventController extends BaseController {
  static readonly MAX_STYLES = 20

  /** GET /admin/style-events — every event, drafts and ended ones included, newest first. */
  async index() {
    const paginator = await StyleEvent.query()
      .with(StyleEvent.withStyles)
      .orderBy([{ startsAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new StyleEventCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /admin/style-events/:event */
  async show() {
    const event = await this.find()

    return new StyleEventResource(event).additional({ status: 'success', message: 'OK', code: 200 })
  }

  /** POST /admin/style-events */
  async store() {
    const { styles, ...attributes } = await this.eventInput()

    const event = await StyleEvent.transaction(async () => {
      const created = await new StyleEvent().fill(attributes).save()

      await created.syncStyles(styles)

      return created
    })

    await recordAdminAction(this.ctx, {
      action: 'style-event.create',
      targetType: 'StyleEvent',
      targetId: event.id,
    })
    await event.load(StyleEvent.withStyles)

    return new StyleEventResource(event)
      .additional({ status: 'success', message: 'Event created', code: 201 })
      .response()
      .setStatusCode(201)
  }

  /** PUT /admin/style-events/:event — replace the event and its styles. */
  async update() {
    const event = await this.find()
    const { styles, ...attributes } = await this.eventInput()

    await StyleEvent.transaction(async () => {
      await event.fill(attributes).save()
      await event.syncStyles(styles)
    })

    await recordAdminAction(this.ctx, {
      action: 'style-event.update',
      targetType: 'StyleEvent',
      targetId: event.id,
    })
    await event.load(StyleEvent.withStyles)

    return new StyleEventResource(event).additional({
      status: 'success',
      message: 'Event updated',
      code: 200,
    })
  }

  /** DELETE /admin/style-events/:event */
  async destroy() {
    const event = await this.find()

    await event.delete()
    await recordAdminAction(this.ctx, {
      action: 'style-event.delete',
      targetType: 'StyleEvent',
      targetId: event.id,
    })

    return new GenericResource({ id: event.id }).additional({
      status: 'success',
      message: 'Event deleted',
      code: 200,
    })
  }

  private async find(): Promise<StyleEvent> {
    const event = await StyleEvent.query()
      .with(StyleEvent.withStyles)
      .where({ id: String(this.params.event) })
      .first()

    if (!event) throw new RequestException('Event not found', 404)

    return event
  }

  /** The validated event fields and its styles in display order. */
  private async eventInput() {
    const data = await this.validate({
      title: ['required', 'string', 'max:40'],
      tagline: ['nullable', 'string', 'max:80'],
      template: ['nullable', `in:${STYLE_EVENT_TEMPLATES.join(',')}`],
      startsAt: ['required', 'string'],
      endsAt: ['required', 'string'],
      published: ['nullable', 'boolean'],
      styles: ['required', 'array'],
    })
    const startsAt = this.date(data.startsAt, 'startsAt')
    const endsAt = this.date(data.endsAt, 'endsAt')

    if (endsAt <= startsAt) throw new RequestException('The end must be after the start', 422)

    return {
      title: String(data.title).trim(),
      tagline: data.tagline ? String(data.tagline) : null,
      template: (data.template as string) ?? 'indigo',
      startsAt,
      endsAt,
      published: Boolean(data.published),
      styles: await this.stylesInput(data.styles as unknown[]),
    }
  }

  private async stylesInput(input: unknown[]): Promise<StyleEventStyleInput[]> {
    if (!input.length) throw new RequestException('Add at least one style', 422)

    if (input.length > AdminStyleEventController.MAX_STYLES) {
      throw new RequestException(
        `An event can have at most ${AdminStyleEventController.MAX_STYLES} styles`,
        422,
      )
    }

    const styles = input.map((raw, index) => this.styleInput(raw, index + 1))
    const designIds = [...new Set(styles.map((style) => style.designId).filter(Boolean))]

    if (designIds.length) {
      const found = await Design.query()
        .whereIn('id', designIds as string[])
        .count()

      if (Number(found) !== designIds.length) {
        throw new RequestException('A picked design no longer exists', 422)
      }
    }

    return styles
  }

  private styleInput(raw: unknown, number: number): StyleEventStyleInput {
    const style = (raw ?? {}) as Record<string, unknown>
    const title = String(style.title ?? '').trim()
    const imageUrl = String(style.imageUrl ?? '').trim()
    const originalPrice = Number(style.originalPrice)
    const eventPrice = Number(style.eventPrice)

    if (!title || title.length > 120) {
      throw new RequestException(`Style ${number} needs a title of up to 120 characters`, 422)
    }

    if (!imageUrl) throw new RequestException(`Style ${number} needs an image`, 422)

    if (!Number.isInteger(originalPrice) || originalPrice <= 0) {
      throw new RequestException(`Style ${number} needs a whole original price`, 422)
    }

    if (!Number.isInteger(eventPrice) || eventPrice <= 0 || eventPrice >= originalPrice) {
      throw new RequestException(
        `Style ${number} needs an event price below its original price`,
        422,
      )
    }

    return {
      id: style.id ? String(style.id) : undefined,
      designId: style.designId ? String(style.designId) : null,
      fashionId: style.fashionId ? String(style.fashionId) : null,
      title,
      imageUrl,
      originalPrice,
      eventPrice,
    }
  }

  private date(value: unknown, key: string): Date {
    const date = new Date(String(value))

    if (Number.isNaN(date.getTime())) throw new RequestException(`${key} must be a date`, 422)

    return date
  }
}

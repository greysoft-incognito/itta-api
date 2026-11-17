import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'
import { StyleEvent } from '@app/models/StyleEvent'
import StyleEventCollection from 'src/app/http/resources/StyleEventCollection'
import StyleEventResource from 'src/app/http/resources/StyleEventResource'
import { StyleEventParticipant } from '@app/models/StyleEventParticipant'
import { StyleEventStyle } from '@app/models/StyleEventStyle'
import StyleEventStyleResource from 'src/app/http/resources/StyleEventStyleResource'
import { TailorProfile } from '@app/models/TailorProfile'

/**
 * StyleEventController
 *
 * The public side of Style Day: the live events behind the marketplace
 * banner, a style's participating tailors, and tailors joining or leaving a
 * style.
 */
export default class StyleEventController extends BaseController {
  static readonly LIVE_LIMIT = 10
  static readonly PARTICIPANT_LIMIT = 50

  /** GET /style-events/live — events live now that have at least one style. */
  async live() {
    const events = await StyleEvent.live()
      .whereHas('styles')
      .with(StyleEvent.withStyles)
      .orderBy([{ endsAt: 'asc' }, { id: 'asc' }])
      .limit(StyleEventController.LIVE_LIMIT)
      .get()

    return new StyleEventCollection(events).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /style-events/:event/styles/:style — a published event's style with its tailors. */
  async style() {
    const style = await this.findStyle()
    const event = style.getAttribute('event') as StyleEvent

    if (!event.published) throw new RequestException('Style not found', 404)

    return this.detail(event, style)
  }

  /** POST /style-events/:event/styles/:style/participation — the tailor opts in. */
  async join() {
    const style = await this.findStyle()
    const event = style.getAttribute('event') as StyleEvent

    if (!event.isLive()) throw new RequestException('This event is not live', 422)

    const tailor = await this.tailorProfile()

    if (!(await style.hasParticipant(tailor.id))) {
      await new StyleEventParticipant()
        .fill({ styleEventStyleId: style.id, tailorProfileId: tailor.id })
        .save()
    }

    return this.detail(event, style, 'You are sewing this style for the event')
  }

  /** DELETE /style-events/:event/styles/:style/participation — the tailor withdraws. */
  async leave() {
    const style = await this.findStyle()
    const tailor = await this.tailorProfile()

    await StyleEventParticipant.query()
      .where({ styleEventStyleId: style.id, tailorProfileId: tailor.id })
      .delete()

    return this.detail(style.getAttribute('event') as StyleEvent, style, 'You left this style')
  }

  private async detail(event: StyleEvent, style: StyleEventStyle, message = 'OK') {
    await event.load(StyleEvent.withStyles)

    const participants = await StyleEventParticipant.query()
      .where({ styleEventStyleId: style.id })
      .with(['tailorProfile.user', 'tailorProfile.avatarMedia'])
      .orderBy([{ createdAt: 'desc' }, { id: 'asc' }])
      .limit(StyleEventController.PARTICIPANT_LIMIT)
      .get()

    style.setAttribute('participants', participants)
    style.setAttribute(
      'participantCount',
      Number(await StyleEventParticipant.query().where({ styleEventStyleId: style.id }).count()),
    )

    if (this.ctx.req.user && this.activeRole() === 'tailor') {
      const tailor = await this.activeTailorProfile()

      style.setAttribute('participating', tailor ? await style.hasParticipant(tailor.id) : false)
    }

    return {
      status: 'success',
      message,
      code: 200,
      data: {
        event: await new StyleEventResource(event).data(),
        style: await new StyleEventStyleResource(style).data(),
      },
    }
  }

  private async findStyle(): Promise<StyleEventStyle> {
    const style = await StyleEventStyle.ofEvent(
      String(this.params.event),
      String(this.params.style),
    )

    if (!style) throw new RequestException('Style not found', 404)

    return style
  }

  private async tailorProfile(): Promise<TailorProfile> {
    const tailor = await this.activeTailorProfile()

    if (!tailor) throw new RequestException('Switch to your tailor profile to join', 403)

    return tailor
  }
}

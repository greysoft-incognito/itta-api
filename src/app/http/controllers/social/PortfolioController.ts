import { FEATURE_KEYS, assertWithinQuota } from 'src/app/support/features'

import { BaseController } from '@controllers/BaseController'
import PortfolioCollection from 'src/app/http/resources/PortfolioCollection'
import { PortfolioItem } from '@app/models/PortfolioItem'
import PortfolioResource from 'src/app/http/resources/PortfolioResource'
import { RequestException } from '@arkstack/common'
import { TailorProfile } from '@app/models/TailorProfile'
import { awardGamification } from 'src/app/support/gamification/award'
import { recordActivity } from 'src/app/support/events'

/**
 * PortfolioController
 *
 * Public listing of a tailor's portfolio plus the owning tailor's
 * create / update / delete / reorder flows.
 */
export default class PortfolioController extends BaseController {
  /** Public: a tailor's portfolio in display order. */
  async index() {
    const items = await PortfolioItem.query()
      .where({ providerId: String(this.params.tailor) })
      .orderBy([{ position: 'asc' }, { id: 'asc' }])
      .get()

    return new PortfolioCollection(items).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Add a portfolio piece (appended to the end by default). */
  async create() {
    const profile = await this.profile()
    const data = await this.validatePiece()
    const count = Number(await PortfolioItem.query().where({ providerId: profile.id }).count())

    await assertWithinQuota(
      profile.userId,
      FEATURE_KEYS.PORTFOLIO_ITEMS,
      'tailor',
      count,
      'portfolio photos',
    )

    const position = data.position ?? count

    const item = await new PortfolioItem()
      .fill({ ...data, providerId: profile.id, position })
      .save()

    await recordActivity({
      userId: this.userId(),
      type: 'PORTFOLIO_ADDED',
      title: 'Portfolio updated',
      description: 'You added a new portfolio piece',
      icon: 'collections',
      meta: { portfolioItemId: item.id },
      dedupeKey: `portfolio:${item.id}`,
    })
    await awardGamification(this.userId(), {
      type: 'portfolio-published',
      key: `portfolio-published:${item.id}`,
    })

    return new PortfolioResource(item)
      .additional({
        status: 'success',
        message: 'Portfolio piece added',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /** Edit a portfolio piece. */
  async update() {
    const item = await this.ownedItem()

    await item.fill(await this.validatePiece()).save()

    return new PortfolioResource(item).additional({
      status: 'success',
      message: 'Portfolio piece updated',
      code: 200,
    })
  }

  /** Delete a portfolio piece. */
  async destroy() {
    const item = await this.ownedItem()

    await item.delete()

    return this.ctx.res.status(204).send()
  }

  /** Reorder the tailor's portfolio to match the given id order. */
  async reorder() {
    const profile = await this.profile()
    const { order } = await this.validate({ order: ['required', 'array'] })
    const owned = new Set(
      (await PortfolioItem.query().where({ providerId: profile.id }).get())
        .all()
        .map((item) => item.id),
    )

    await PortfolioItem.transaction(async () => {
      let position = 0

      for (const id of order as unknown[]) {
        if (!owned.has(String(id))) continue
        await PortfolioItem.query()
          .where({ id: String(id) })
          .update({ position: position++ })
      }
    })

    const items = await PortfolioItem.query()
      .where({ providerId: profile.id })
      .orderBy([{ position: 'asc' }, { id: 'asc' }])
      .get()

    return new PortfolioCollection(items).additional({
      status: 'success',
      message: 'Portfolio reordered',
      code: 200,
    })
  }

  private validatePiece() {
    return this.validate({
      swatch: ['nullable', 'string'],
      imageUrl: ['nullable', 'string'],
      caption: ['nullable', 'string'],
      garmentTag: ['nullable', 'string'],
      position: ['nullable', 'integer', 'min:0'],
    })
  }

  private async profile(): Promise<TailorProfile> {
    const profile = await this.activeTailorProfile()

    if (!profile) throw new RequestException('A tailor profile is required', 403)

    return profile
  }

  private async ownedItem(): Promise<PortfolioItem> {
    const profile = await this.profile()
    const item = await PortfolioItem.query()
      .where({ id: String(this.params.portfolioItem), providerId: profile.id })
      .first()

    if (!item) throw new RequestException('Portfolio item not found', 404)

    return item
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }
}

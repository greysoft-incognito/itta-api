import { FEATURE_KEYS, assertWithinQuota, featureAllowance } from 'src/app/support/features'

import { BaseController } from '@controllers/BaseController'
import { GenericResource } from 'resora'
import { QueryBuilder } from 'arkormx'
import { Design } from '@app/models/Design'
import { Promotion } from '@app/models/Promotion'
import PromotionResource from 'src/app/http/resources/PromotionResource'
import { RequestException } from '@arkstack/common'

/** How long one promoted slot lifts a listing. */
const PROMOTION_DAYS = 7

/** Midnight UTC on the first of the current month — slots reset monthly. */
function monthStart(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1))
}

/**
 * PromotionController
 *
 * A tailor spends their plan's monthly promoted slots (`promoted_slots`) to put
 * one of their designs at the top of discovery feeds for a week.
 */
export default class PromotionController extends BaseController {
  /**
   * GET /me/promotions — promotions started this month plus any still running
   * from earlier, and the slot allowance (slots count only this month's starts).
   */
  async index() {
    const userId = this.userId()
    const since = monthStart()
    const promotions = (
      await Promotion.query()
        .where({ userId })
        .where((q: QueryBuilder<Promotion>) =>
          q.where('startsAt', '>=', since).orWhere('endsAt', '>', new Date()),
        )
        .orderBy({ startsAt: 'desc' })
        .get()
    ).all()
    const used = promotions.filter((promotion) => new Date(promotion.startsAt) >= since).length
    const allowance = await featureAllowance(userId, FEATURE_KEYS.PROMOTED_SLOTS, 'tailor')

    return new GenericResource({
      promotions: promotions.map((promotion) => new PromotionResource(promotion).data()),
      slots: {
        used,
        limit: allowance.included ? allowance.quota : 0,
      },
    }).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** POST /me/promotions — promote one of the tailor's designs for a week. */
  async store() {
    const userId = this.userId()
    const data = await this.validate({ designId: ['required', 'string'] })
    const design = await Design.query().find(String(data.designId))

    if (!design || design.userId !== userId) throw new RequestException('Design not found', 404)

    if (design.archived) throw new RequestException('Unarchive the design to promote it', 422)

    const now = new Date()
    const running = await Promotion.query()
      .where({ promotableType: 'Design', promotableId: design.id })
      .where('endsAt', '>', now)
      .first()

    if (running) throw new RequestException('This design is already promoted', 409)

    const used = Number(
      await Promotion.query().where({ userId }).where('startsAt', '>=', monthStart(now)).count(),
    )

    await assertWithinQuota(
      userId,
      FEATURE_KEYS.PROMOTED_SLOTS,
      'tailor',
      used,
      'promoted listings this month',
    )

    const promotion = await new Promotion()
      .fill({
        userId,
        promotableType: 'Design',
        promotableId: design.id,
        startsAt: now,
        endsAt: new Date(now.getTime() + PROMOTION_DAYS * 24 * 60 * 60 * 1000),
      })
      .save()

    return new PromotionResource(promotion)
      .additional({ status: 'success', message: 'Design promoted', code: 201 })
      .response()
      .setStatusCode(201)
  }

  /** DELETE /me/promotions/:promotion — end a promotion early (the slot stays used). */
  async destroy() {
    const promotion = await Promotion.query().find(String(this.params.promotion))

    if (!promotion || promotion.userId !== this.userId()) {
      throw new RequestException('Promotion not found', 404)
    }

    if (new Date(promotion.endsAt) > new Date()) {
      await promotion.fill({ endsAt: new Date() }).save()
    }

    return new PromotionResource(promotion).additional({
      status: 'success',
      message: 'Promotion ended',
      code: 200,
    })
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }
}

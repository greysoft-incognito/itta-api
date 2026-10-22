import { Resource } from 'resora'

/**
 * PromotionResource
 *
 * One promoted listing slot: what is promoted and for how long. `active` is true
 * while the window is running.
 */
export default class PromotionResource extends Resource {
  data() {
    const now = Date.now()
    const startsAt = new Date(this.startsAt)
    const endsAt = new Date(this.endsAt)

    return {
      id: this.id,
      promotableType: this.promotableType,
      promotableId: this.promotableId,
      startsAt: this.startsAt,
      endsAt: this.endsAt,
      active: startsAt.getTime() <= now && endsAt.getTime() > now,
    }
  }
}

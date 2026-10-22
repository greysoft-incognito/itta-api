import { Model } from 'arkormx'

/**
 * Promotion
 *
 * One promoted listing slot in use: `promotableType`/`promotableId` is the
 * listing (a Design today) lifted to the top of discovery between `startsAt` and
 * `endsAt`. Slots are counted per calendar month against the owner's plan
 * (`promoted_slots` quota).
 */
export class Promotion extends Model {
  protected static table = 'promotions'

  declare id: string
  declare userId: string
  declare promotableType: string
  declare promotableId: string
  declare startsAt: Date
  declare endsAt: Date
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    userId: 'user_id',
    promotableType: 'promotable_type',
    promotableId: 'promotable_id',
    startsAt: 'starts_at',
    endsAt: 'ends_at',
  }
}

import { CastMap, Model } from 'arkormx'

import type { PartnerScope } from 'src/app/support/partners/scopes'

/**
 * MeasurementLinkCode
 *
 * A one-time code a user gives a partner so it can link to their measurements.
 * `measurementId` pins a profile; null follows the user's default.
 */
export class MeasurementLinkCode extends Model {
  protected static table = 'measurement_link_codes'

  declare id: string
  declare userId: string
  declare measurementId?: string | null
  declare scopes: PartnerScope[]
  declare codeHash: string
  declare expiresAt: Date
  declare consumedAt?: Date | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    userId: 'user_id',
    measurementId: 'measurement_id',
    codeHash: 'code_hash',
    expiresAt: 'expires_at',
    consumedAt: 'consumed_at',
  }

  protected override casts: CastMap = {
    scopes: 'json',
  }

  isRedeemable(now = Date.now()): boolean {
    return !this.consumedAt && new Date(this.expiresAt).getTime() > now
  }
}

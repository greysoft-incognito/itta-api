import { Model } from 'arkormx'

import type { MeasurementGrant } from './MeasurementGrant'

export type PartnerAccessAction = 'link' | 'sizes' | 'fit' | 'measurements' | 'unlink'

/** PartnerAccessLog: one partner action on a linked user's data. */
export class PartnerAccessLog extends Model {
  protected static table = 'partner_access_logs'

  declare id: string
  declare grantId: string
  declare partnerClientId: string
  declare userId: string
  declare action: PartnerAccessAction
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    grantId: 'grant_id',
    partnerClientId: 'partner_client_id',
    userId: 'user_id',
  }

  static async record(grant: MeasurementGrant, action: PartnerAccessAction): Promise<void> {
    await new PartnerAccessLog()
      .fill({
        grantId: grant.id,
        partnerClientId: grant.partnerClientId,
        userId: grant.userId,
        action,
      })
      .save()
  }
}

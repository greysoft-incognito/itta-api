import { CastMap, Model } from 'arkormx'

import { Measurement } from './Measurement'
import { type PartnerAccessAction, PartnerAccessLog } from './PartnerAccessLog'
import { PartnerClient } from './PartnerClient'
import type { PartnerScope } from 'src/app/support/partners/scopes'
import { SecretToken } from 'src/app/support/partners/SecretToken'

/**
 * MeasurementGrant
 *
 * A user's consent for one partner to read their sizing, limited to `scopes`.
 * The partner holds the grant token; `revokedAt` ends it.
 */
export class MeasurementGrant extends Model {
  protected static table = 'measurement_grants'

  declare id: string
  declare userId: string
  declare partnerClientId: string
  declare measurementId?: string | null
  declare scopes: PartnerScope[]
  declare externalRef?: string | null
  declare tokenHash: string
  declare lastUsedAt?: Date | null
  declare revokedAt?: Date | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    userId: 'user_id',
    partnerClientId: 'partner_client_id',
    measurementId: 'measurement_id',
    externalRef: 'external_ref',
    tokenHash: 'token_hash',
    lastUsedAt: 'last_used_at',
    revokedAt: 'revoked_at',
  }

  protected override casts: CastMap = {
    scopes: 'json',
  }

  partner() {
    return this.belongsTo(PartnerClient, 'partnerClientId', 'id')
  }

  /** The active grant a token belongs to, or null. */
  static async findActiveByToken(token: string): Promise<MeasurementGrant | null> {
    const grant = await MeasurementGrant.query()
      .where({ tokenHash: SecretToken.hash(token) })
      .first()

    return grant && grant.isActive() ? grant : null
  }

  isActive(): boolean {
    return !this.revokedAt
  }

  allows(scope: PartnerScope): boolean {
    return (this.scopes ?? []).includes(scope)
  }

  /** The profile this grant reads: the pinned one, else the user's default. */
  async profile(): Promise<Measurement | null> {
    if (this.measurementId) return Measurement.query().find(this.measurementId)

    return Measurement.defaultFor(this.userId)
  }

  /** Stamp the grant as used and log the read. */
  async recordUse(action: PartnerAccessAction): Promise<void> {
    await this.fill({ lastUsedAt: new Date() }).save()
    await PartnerAccessLog.record(this, action)
  }

  async revoke(): Promise<void> {
    if (this.revokedAt) return

    await this.fill({ revokedAt: new Date() }).save()
  }
}

import { CastMap, Model } from 'arkormx'
import { type PartnerScope, normaliseScopes } from 'src/app/support/partners/scopes'

import { SecretToken } from 'src/app/support/partners/SecretToken'
import { randomBytes } from 'node:crypto'

export type PartnerClientStatus = 'active' | 'suspended'

interface ProvisionInput {
  name: string
  slug: string
  allowedScopes: PartnerScope[]
  contactEmail?: string | null
}

/**
 * PartnerClient
 *
 * A business that reads linked users' sizing through the partner API. It signs
 * every call with `clientId` and a secret; `allowedScopes` caps what any of its
 * grants may hold, whatever a user ticks.
 */
export class PartnerClient extends Model {
  protected static table = 'partner_clients'

  declare id: string
  declare name: string
  declare slug: string
  declare status: PartnerClientStatus
  declare clientId: string
  declare secretHash: string
  declare allowedScopes: PartnerScope[]
  declare contactEmail?: string | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    clientId: 'client_id',
    secretHash: 'secret_hash',
    allowedScopes: 'allowed_scopes',
    contactEmail: 'contact_email',
  }

  protected override casts: CastMap = {
    allowedScopes: 'json',
  }

  /** Create a partner and return it with its plain secret, which is never stored. */
  static async provision(
    input: ProvisionInput,
  ): Promise<{ partner: PartnerClient; secret: string }> {
    const secret = SecretToken.generate('itps')
    const partner = await new PartnerClient()
      .fill({
        name: input.name,
        slug: input.slug,
        status: 'active',
        clientId: `itpc_${randomBytes(12).toString('hex')}`,
        secretHash: SecretToken.hash(secret),
        allowedScopes: normaliseScopes(input.allowedScopes),
        contactEmail: input.contactEmail ?? null,
      })
      .save()

    return { partner, secret }
  }

  /** Authenticate a `clientId` and secret pair; null when either is wrong. */
  static async authenticate(clientId: string, secret: string): Promise<PartnerClient | null> {
    const partner = await PartnerClient.query().where({ clientId }).first()

    if (!partner || !SecretToken.matches(secret, partner.secretHash)) return null

    return partner
  }

  /** Replace the secret; the old one stops working at once. */
  async rotateSecret(): Promise<string> {
    const secret = SecretToken.generate('itps')

    await this.fill({ secretHash: SecretToken.hash(secret) }).save()

    return secret
  }

  isActive(): boolean {
    return this.status === 'active'
  }

  /** The subset of `requested` this partner is allowed to hold. */
  permittedScopes(requested: PartnerScope[]): PartnerScope[] {
    const allowed = normaliseScopes(this.allowedScopes)

    return requested.filter((scope) => allowed.includes(scope))
  }
}

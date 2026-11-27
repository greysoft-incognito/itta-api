import { type PartnerScope, normaliseScopes } from './scopes'

import { Measurement } from '@app/models/Measurement'
import { MeasurementGrant } from '@app/models/MeasurementGrant'
import { MeasurementLinkCode } from '@app/models/MeasurementLinkCode'
import { PartnerAccessLog } from '@app/models/PartnerAccessLog'
import type { PartnerClient } from '@app/models/PartnerClient'
import { RequestException } from '@arkstack/common'
import { SecretToken } from './SecretToken'
import { randomInt } from 'node:crypto'

/** Unambiguous characters only (no 0/O, 1/I/L), so a code survives being read aloud. */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
const CODE_PREFIX = 'ITM'

export const LINK_CODE_TTL_MINUTES = 15
export const PARTNER_ACCESS_LOG_RETENTION_DAYS = 180

interface IssueInput {
  measurementId?: string | null
  scopes: PartnerScope[]
}

/**
 * MeasurementLinking
 *
 * The consent lifecycle between a user and a partner: the user issues a
 * one-time code, the partner redeems it for a grant token, and either side can
 * end the grant.
 */
export class MeasurementLinking {
  /** Issue a code for the user. The plain code is returned once and never stored. */
  static async issueCode(userId: string, input: IssueInput) {
    const scopes = normaliseScopes(input.scopes)

    if (!scopes.includes('sizes') && !scopes.includes('measurements')) {
      throw new RequestException('Choose at least one thing to share', 422)
    }

    if (input.measurementId) {
      const profile = await Measurement.query().find(input.measurementId)

      if (!profile || profile.userId !== userId) {
        throw new RequestException('Measurement profile not found', 404)
      }
    } else if (!(await Measurement.defaultFor(userId))) {
      throw new RequestException('Save a measurement profile before connecting a shop', 422)
    }

    const code = MeasurementLinking.generateCode()
    const expiresAt = new Date(Date.now() + LINK_CODE_TTL_MINUTES * 60_000)

    await new MeasurementLinkCode()
      .fill({
        userId,
        measurementId: input.measurementId ?? null,
        scopes,
        codeHash: SecretToken.hash(MeasurementLinking.canonical(code)),
        expiresAt,
      })
      .save()

    return { code, scopes, expiresAt }
  }

  /**
   * Redeem a code for a grant. A user holds at most one live grant per partner,
   * so relinking replaces the previous one.
   */
  static async redeem(partner: PartnerClient, code: string, externalRef?: string | null) {
    const link = await MeasurementLinkCode.query()
      .where({ codeHash: SecretToken.hash(MeasurementLinking.canonical(code)) })
      .first()

    if (!link || !link.isRedeemable()) {
      throw new RequestException('This code is invalid or has expired', 422)
    }

    const scopes = partner.permittedScopes(normaliseScopes(link.scopes))

    if (!scopes.length) {
      throw new RequestException('This partner cannot receive what the user chose to share', 403)
    }

    const token = SecretToken.generate('itmg')

    const grant = await MeasurementGrant.transaction(async () => {
      await link.fill({ consumedAt: new Date() }).save()

      const previous = await MeasurementGrant.query()
        .where({ userId: link.userId, partnerClientId: partner.id })
        .whereNull('revokedAt')
        .get()

      for (const old of previous.all()) await old.revoke()

      return new MeasurementGrant()
        .fill({
          userId: link.userId,
          partnerClientId: partner.id,
          measurementId: link.measurementId ?? null,
          scopes,
          externalRef: externalRef ?? null,
          tokenHash: SecretToken.hash(token),
        })
        .save()
    })

    await PartnerAccessLog.record(grant, 'link')

    return { grant, token }
  }

  /**
   * Delete expired codes (a used code expires within the same window) and access
   * logs past retention, as set-based deletes.
   */
  static async prune(now = Date.now()): Promise<{ codes: number; logs: number }> {
    const epoch = new Date(0)
    const expired = () =>
      MeasurementLinkCode.query().whereBetween('expiresAt', [epoch, new Date(now)])
    const cutoff = new Date(now - PARTNER_ACCESS_LOG_RETENTION_DAYS * 86_400_000)
    const stale = () => PartnerAccessLog.query().whereBetween('createdAt', [epoch, cutoff])

    const codes = Number(await expired().count())
    const logs = Number(await stale().count())

    if (codes) await expired().delete()

    if (logs) await stale().delete()

    return { codes, logs }
  }

  /** Codes are matched case- and separator-insensitively. */
  static canonical(code: string): string {
    return String(code)
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '')
  }

  private static generateCode(): string {
    const pick = () =>
      Array.from({ length: 4 }, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join('')

    return `${CODE_PREFIX}-${pick()}-${pick()}`
  }
}

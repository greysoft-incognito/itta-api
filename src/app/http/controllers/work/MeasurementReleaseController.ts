import {
  RELEASING_STATUSES,
  measurementsForOrder,
  summarize,
} from 'src/app/support/measurement-release'

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { ClientProfile } from '@app/models/ClientProfile'
import { DirectSewRequest } from '@app/models/DirectSewRequest'
import { Job } from '@app/models/Job'
import { Measurement } from '@app/models/Measurement'
import { MeasurementGrant } from '@app/models/MeasurementGrant'
import { PartnerClient } from '@app/models/PartnerClient'
import { RequestException } from '@arkstack/common'
import { TailorProfile } from '@app/models/TailorProfile'
import { completenessOf } from 'src/app/support/measurement-zones'

/**
 * MeasurementReleaseController
 *
 * The path from a client's measurements to the tailor sewing for them
 * (BACKEND_TODO §8.aa) — the product's core promise, which until now had no
 * endpoint behind it.
 *
 * Three reads, each authorised by a relationship rather than a role:
 *
 * - `GET /orders/:job/measurements` — full profile, for the tailor on that
 *   order, while the order is live.
 * - `GET /sew-requests/:directSewRequest/measurements/summary` — coverage only,
 *   no values, for a tailor deciding whether to accept.
 * - `GET /me/measurements/access` — who currently holds the caller's
 *   measurements (tailors on live orders and linked partner shops), so the
 *   promised audience is inspectable.
 */
export default class MeasurementReleaseController extends BaseController {
  /**
   * Full release to the assigned tailor.
   *
   * @param job
   */
  @Bind()
  async forOrder(job: Job) {
    const tailorProfile = await this.activeTailorProfile()

    if (!tailorProfile || job.providerId !== tailorProfile.id) {
      throw new RequestException('Only the tailor on this order can read its measurements', 403)
    }

    // Expiry is the order's own lifecycle: once it completes or is cancelled
    // the relationship that justified the read is over.
    if (!RELEASING_STATUSES.includes(job.status)) {
      throw new RequestException(
        `Measurements are only available while an order is in progress (this one is ${job.status})`,
        403,
      )
    }

    const released = await measurementsForOrder(job)

    return this.ok(
      released ?? {
        profileLabel: null,
        unit: 'cm',
        completion: 0,
        source: 'live',
        capturedAt: null,
        zones: [],
        missingZones: [],
        estimatedZones: [],
        estimatedConfidence: {},
      },
      released ? 'OK' : 'This client has not saved any measurements yet',
    )
  }

  /**
   * Coverage summary for a tailor still deciding, with no values attached.
   *
   * @param directSewRequest
   */
  @Bind()
  async summaryForRequest(directSewRequest: DirectSewRequest) {
    const tailorProfile = await this.activeTailorProfile()
    const isProvider =
      directSewRequest.providerId === this.ctx.req.user!.id ||
      (tailorProfile && directSewRequest.providerId === tailorProfile.id)

    if (!isProvider) {
      throw new RequestException('Only the tailor this request was sent to can read it', 403)
    }

    const values = (directSewRequest.snapshotValues ?? {}) as Record<string, number>
    const profile = directSewRequest.measurementProfileId
      ? await Measurement.query().find(directSewRequest.measurementProfileId)
      : null

    return this.ok(
      summarize(
        directSewRequest.snapshotLabel ?? null,
        values,
        (profile?.unitPreference as 'cm' | 'in') ?? 'cm',
        Object.keys(profile?.estimatedZones ?? {}),
      ),
    )
  }

  /**
   * Who currently holds the caller's measurements.
   *
   * Derived from live orders rather than a grant table, so it cannot drift from
   * the reads it describes: every row here is an order that would answer
   * `forOrder` right now, and rows disappear on their own as orders close.
   */
  async holders() {
    const clientProfile = await ClientProfile.query()
      .where({ userId: this.ctx.req.user!.id })
      .first()

    const partners = await this.partnerHolders()

    if (!clientProfile) return this.ok({ holders: [], partners })

    const orders = await Job.query()
      .where({ clientId: clientProfile.id })
      .whereIn('status', RELEASING_STATUSES as unknown as never[])
      .orderBy({ createdAt: 'desc' })
      .get()

    const rows = (orders as unknown as Job[]).filter((order) => Boolean(order.providerId))
    const profiles = await Promise.all(
      rows.map((order) => TailorProfile.query().find(order.providerId as string)),
    )

    return this.ok({
      holders: rows.map((order, index) => ({
        orderId: order.id,
        orderTitle: order.title ?? null,
        orderStatus: order.status,
        tailorProfileId: order.providerId ?? null,
        // The order snapshots the provider's name at creation; the profile's
        // handle is the fallback for older rows that predate that.
        tailorName:
          order.providerName ??
          ((profiles[index]?.getAttribute?.('username') ?? null) as string | null),
        // Stated rather than implied: this is what ends the access.
        expiresWhen: 'This order is completed or cancelled',
        since: order.createdAt ? new Date(order.createdAt).toISOString() : null,
      })),
      partners,
    })
  }

  /**
   * Partner shops the caller has linked. Bounded by the partner registry: a user
   * holds at most one live grant per partner.
   */
  protected async partnerHolders() {
    const grants = (
      await MeasurementGrant.query()
        .where({ userId: this.ctx.req.user!.id })
        .whereNull('revokedAt')
        .orderBy({ createdAt: 'desc' })
        .get()
    ).all()
    const partnerIds = [...new Set(grants.map((grant) => grant.partnerClientId))]
    const partners = partnerIds.length
      ? (await PartnerClient.query().whereIn('id', partnerIds).get()).all()
      : []
    const names = new Map(partners.map((partner) => [partner.id, partner.name]))

    return grants.map((grant) => ({
      grantId: grant.id,
      partnerName: names.get(grant.partnerClientId) ?? null,
      scopes: grant.scopes,
      measurementId: grant.measurementId ?? null,
      since: grant.createdAt ? new Date(grant.createdAt).toISOString() : null,
      lastUsedAt: grant.lastUsedAt ? new Date(grant.lastUsedAt).toISOString() : null,
      expiresWhen: 'You disconnect this shop',
    }))
  }

  /** Completion of a raw values map — kept here so callers need one import. */
  protected completionOf(values: Record<string, number>): number {
    return completenessOf(values)
  }

  private ok(data: unknown, message = 'OK') {
    return { status: 'success', message, code: 200, data }
  }
}

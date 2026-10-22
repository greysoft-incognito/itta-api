import { claim, unassign } from 'src/app/support/shipments'

import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'
import { Rider } from '@app/models/Rider'
import { Shipment, type ShipmentStatus } from '@app/models/Shipment'
import ShipmentCollection from 'src/app/http/resources/ShipmentCollection'
import ShipmentResource from 'src/app/http/resources/ShipmentResource'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

/** Runs still in motion: the board's default view. */
const LIVE: ShipmentStatus[] = ['unassigned', 'assigned', 'picked-up', 'in-transit']
/** Runs a rider has and hasn't collected yet. */
const ACTIVE: ShipmentStatus[] = ['assigned', 'picked-up', 'in-transit']

/**
 * Admin/DispatchController
 *
 * The ops dispatch board (§8.z): every run across the platform, and the two
 * manual levers when the rider pool doesn't sort itself out: assign a run to a
 * rider, or take it back. Gated by `delivery.manage`, audited.
 */
export default class AdminDispatchController extends BaseController {
  /**
   * GET /admin/shipments — live runs by default; `status` (a status, `active`, or
   * `open` = waiting for a rider), `unassignedOnly`, `leg`, `city`.
   */
  async index() {
    const status = this.query.status ? String(this.query.status) : null
    const statuses: ShipmentStatus[] =
      String(this.query.unassignedOnly) === 'true' || status === 'open'
        ? ['unassigned']
        : status === 'active'
          ? ACTIVE
          : status
            ? [status as ShipmentStatus]
            : LIVE

    const shipments = await Shipment.query()
      .whereIn('status', statuses)
      .when(Boolean(this.query.leg), (q) => q.where({ leg: String(this.query.leg) }))
      .when(Boolean(this.query.city), (q) =>
        q.where({ city: String(this.query.city).toLowerCase() }),
      )
      .with(['events', 'fashionId'])
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new ShipmentCollection(shipments).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** POST /admin/shipments/:shipment/assign — hand a waiting run to a rider. */
  async assign() {
    const shipment = await this.resolve()
    const { riderId } = await this.validate({ riderId: ['required', 'string'] })
    const rider = await Rider.query()
      .where({ id: String(riderId) })
      .first()

    if (!rider) throw new RequestException('That rider was not found', 422)

    if (!rider.active) throw new RequestException('This rider is suspended', 422)

    const assigned = await claim(shipment, rider, { role: 'admin', name: this.adminName() })

    await recordAdminAction(this.ctx, {
      action: 'shipment.assign',
      targetType: 'Shipment',
      targetId: shipment.id,
      meta: { riderId: rider.id },
    })

    return this.respond(assigned, 'Run assigned')
  }

  /** POST /admin/shipments/:shipment/unassign — take a run back before pickup. */
  async unassign() {
    const shipment = await this.resolve()
    const { reason } = await this.validate({ reason: ['required', 'string', 'max:500'] })

    if (shipment.status !== 'assigned') {
      throw new RequestException(
        shipment.status === 'unassigned'
          ? 'This run has no rider to take it from'
          : 'This run has already been collected; mark it failed instead',
        409,
      )
    }

    const released = await unassign(shipment, String(reason), {
      role: 'admin',
      name: this.adminName(),
    })

    await recordAdminAction(this.ctx, {
      action: 'shipment.unassign',
      targetType: 'Shipment',
      targetId: shipment.id,
      meta: { reason },
    })

    return this.respond(released, 'Run returned to the pool')
  }

  private async respond(shipment: Shipment, message: string) {
    await shipment.load(['events', 'fashionId'])

    return new ShipmentResource(shipment).additional({ status: 'success', message, code: 200 })
  }

  private resolve(): Promise<Shipment> {
    return Shipment.query().findOrFail(String(this.params.shipment))
  }

  private adminName(): string | null {
    const user = this.ctx.req.user as { firstName?: string; lastName?: string } | undefined

    return [user?.firstName, user?.lastName].filter(Boolean).join(' ') || null
  }
}

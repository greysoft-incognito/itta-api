import { BaseController } from '@controllers/BaseController'
import { Rider } from '@app/models/Rider'
import RiderResource from 'src/app/http/resources/RiderResource'
import { Shipment } from '@app/models/Shipment'
import ShipmentCollection from 'src/app/http/resources/ShipmentCollection'
import ShipmentResource from 'src/app/http/resources/ShipmentResource'
import { cityKey } from 'src/app/support/delivery-pricing'
import { perPage } from '@arkstack/common'

/**
 * RiderController
 *
 * The rider's own app surface (§8.z). Every action here is scoped to the rider
 * resolved by `requireRider` — riders are admin-provisioned User-level rows, not
 * a self-serve profile, so none of this reads the `X-Itta-Profile` header.
 */
export default class RiderController extends BaseController {
  /** GET /me/rider — the rider's own profile. */
  async me() {
    const rider = await this.rider()

    await rider.load('user')

    return new RiderResource(rider).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** PATCH /me/rider/availability — go online/offline. */
  async availability() {
    const { online } = await this.validate({ online: ['required', 'boolean'] })
    const rider = await this.rider()

    await rider.fill({ online: Boolean(online) }).save()
    await rider.load('user')

    return new RiderResource(rider).additional({
      status: 'success',
      message: online ? 'You are online' : 'You are offline',
      code: 200,
    })
  }

  /**
   * GET /me/rider/offers — runs this rider could take.
   *
   * Matched on city, and served only while they are online and free: a rider
   * carrying a run has nothing to choose from in v1, and an offline rider has
   * opted out.
   */
  async offers() {
    const rider = await this.rider()

    if (!rider.isAvailable()) {
      return new ShipmentCollection([]).additional({
        status: 'success',
        message: rider.activeShipmentId ? 'You are already carrying a run' : 'You are offline',
        code: 200,
      })
    }

    const offers = await Shipment.query()
      .where({ status: 'unassigned' })
      .when(Boolean(cityKey(rider.city)), (q) => q.where({ city: cityKey(rider.city) }))
      .with(['events', 'fashionId'])
      // Oldest first: a run that has waited longest is offered first.
      .orderBy([{ requestedAt: 'asc' }, { id: 'asc' }])
      .paginate(perPage(this.query))

    return new ShipmentCollection(offers).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /me/rider/active — the one run they hold, or null. */
  async active() {
    const rider = await this.rider()

    if (!rider.activeShipmentId) {
      return { status: 'success', message: 'No active run', code: 200, data: null }
    }

    const shipment = await Shipment.query()
      .with(['events', 'fashionId'])
      .findOrFail(rider.activeShipmentId)

    return new ShipmentResource(shipment).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** GET /me/rider/history — runs this rider has finished, newest first. */
  async history() {
    const rider = await this.rider()

    const runs = await Shipment.query()
      .where({ riderId: rider.id })
      .whereIn('status', ['delivered', 'failed', 'cancelled'])
      .with(['events', 'fashionId'])
      .orderBy([{ deliveredAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new ShipmentCollection(runs).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * GET /me/rider/earnings — what the rider has earned.
   *
   * Only `riderFee` is ever reported: the platform's margin is not the rider's
   * business, and `shippingFee` (what the customer paid) would overstate it.
   */
  async earnings() {
    const rider = await this.rider()

    const delivered = (
      await Shipment.query().where({ riderId: rider.id, status: 'delivered' }).get()
    ).all()

    const total = delivered.reduce((sum, run) => sum + Number(run.riderFee ?? 0), 0)

    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: {
        currency: 'NGN',
        totalEarned: total,
        completedRuns: delivered.length,
        failedRuns: Number(rider.failedRuns ?? 0),
      },
    }
  }

  /** The rider resolved by `requireRider`. */
  private async rider(): Promise<Rider> {
    return (this.ctx.req as unknown as { rider: Rider }).rider
  }
}

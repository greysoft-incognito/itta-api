import { BaseController } from '@controllers/BaseController'
import { Hash, RequestException, perPage } from '@arkstack/common'
import { Rider } from '@app/models/Rider'
import { Shipment, type ShipmentStatus } from '@app/models/Shipment'
import ShipmentCollection from 'src/app/http/resources/ShipmentCollection'
import RiderCollection from 'src/app/http/resources/RiderCollection'
import RiderResource from 'src/app/http/resources/RiderResource'
import { User } from '@app/models/User'
import { randomUUID } from 'node:crypto'
import { recordAdminAction } from '@app/support/admin-audit'

const VEHICLES = ['bike', 'car', 'van', 'foot']

/**
 * Admin/RiderController
 *
 * The rider roster (§8.z). Riders never self-register: ops provision them here,
 * and suspend or restore them without losing their run history. Gated by
 * `delivery.manage`, audited.
 */
export default class AdminRiderController extends BaseController {
  /** GET /admin/riders — `city`, and `availableOnly` for the assign picker. */
  async index() {
    const riders = await Rider.query()
      .with('user')
      .when(Boolean(this.query.city), (q) =>
        q.where({ city: String(this.query.city).toLowerCase() }),
      )
      .when(String(this.query.availableOnly) === 'true', (q) =>
        q.where({ active: true, online: true }).whereNull('activeShipmentId'),
      )
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new RiderCollection(riders).additional({ status: 'success', message: 'OK', code: 200 })
  }

  /** GET /admin/riders/:rider — the rider with contact details and earnings. */
  async show() {
    const rider = await this.resolve()
    const delivered = (
      await Shipment.query().where({ riderId: rider.id, status: 'delivered' }).get()
    ).all()

    // Only `riderFee` counts: what the rider earns, not what the customer paid.
    rider.setAttribute('earnings', {
      currency: 'NGN',
      totalEarned: delivered.reduce((sum, run) => sum + Number(run.riderFee ?? 0), 0),
      completedRuns: delivered.length,
      failedRuns: Number(rider.failedRuns ?? 0),
    })

    return this.respond(rider, 'OK')
  }

  /**
   * GET /admin/riders/:rider/runs — the rider's runs, newest first; `status=active`
   * for the run in hand, `finished` for the history.
   */
  async runs() {
    const rider = await this.resolve()
    const status = String(this.query.status ?? '')
    const statuses: ShipmentStatus[] | null =
      status === 'active'
        ? ['assigned', 'picked-up', 'in-transit']
        : status === 'finished'
          ? ['delivered', 'failed', 'cancelled']
          : null

    const runs = await Shipment.query()
      .where({ riderId: rider.id })
      .when(Boolean(statuses), (q) => q.whereIn('status', statuses!))
      .with(['events', 'fashionId'])
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new ShipmentCollection(runs).additional({ status: 'success', message: 'OK', code: 200 })
  }

  /**
   * POST /admin/riders — provision a rider. A new person gets an account with an
   * unusable password and sets their own with "Forgot password"; an existing
   * account (a client who also rides) gets the rider record added to it.
   */
  async store() {
    const data = await this.validate({
      name: ['required', 'string', 'max:120'],
      email: ['required', 'email'],
      phone: ['required', 'string', 'max:32'],
      city: ['required', 'string', 'max:80'],
      vehicle: ['required', `in:${VEHICLES.join(',')}`],
      plateNumber: ['nullable', 'string', 'max:20'],
    })

    const email = String(data.email).toLowerCase()
    let user = await User.query().where({ email }).first()

    if (user && (await Rider.query().where({ userId: user.id }).first())) {
      throw new RequestException('This person is already a rider', 409)
    }

    if (!user) {
      if (
        await User.query()
          .where({ phone: String(data.phone) })
          .first()
      ) {
        throw new RequestException('That phone number belongs to another account', 422)
      }

      const [firstName, ...rest] = String(data.name).trim().split(/\s+/)

      user = await new User()
        .fill({
          firstName,
          lastName: rest.join(' ') || firstName,
          email,
          phone: String(data.phone),
          password: await Hash.make(randomUUID()),
          role: 'client',
        })
        .save()
    }

    const rider = await new Rider()
      .fill({
        userId: user.id,
        vehicle: data.vehicle,
        plateNumber: data.plateNumber ?? null,
        city: String(data.city).toLowerCase(),
        online: false,
        active: true,
      })
      .save()

    await recordAdminAction(this.ctx, {
      action: 'rider.create',
      targetType: 'Rider',
      targetId: rider.id,
      meta: { userId: user.id },
    })

    return this.respond(rider, 'Rider created', 201)
  }

  /** PATCH /admin/riders/:rider/active — suspend or restore; a suspended rider goes offline. */
  async setActive() {
    const rider = await this.resolve()
    const { active } = await this.validate({ active: ['required', 'boolean'] })
    const on = active === true || active === 'true' || active === 1 || active === '1'

    await rider.fill(on ? { active: true } : { active: false, online: false }).save()
    await recordAdminAction(this.ctx, {
      action: on ? 'rider.restore' : 'rider.suspend',
      targetType: 'Rider',
      targetId: rider.id,
    })

    return this.respond(rider, on ? 'Rider restored' : 'Rider suspended')
  }

  private async respond(rider: Rider, message: string, code = 200) {
    await rider.load('user')

    return new RiderResource(rider)
      .additional({ status: 'success', message, code })
      .response()
      .setStatusCode(code)
  }

  private resolve(): Promise<Rider> {
    return Rider.query().findOrFail(String(this.params.rider))
  }
}

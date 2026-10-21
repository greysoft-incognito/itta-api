import AdminRentalItemCollection from 'src/app/http/resources/AdminRentalItemCollection'
import AdminRentalItemResource from 'src/app/http/resources/AdminRentalItemResource'
import { BaseController } from '@controllers/BaseController'
import { Rental } from '@app/models/Rental'
import RentalCollection from 'src/app/http/resources/RentalCollection'
import { RentalItem } from '@app/models/RentalItem'
import RentalResource from 'src/app/http/resources/RentalResource'
import { RequestException } from '@arkstack/common'
import { bookedWindowsFor } from '@app/support/rentals'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'

/**
 * Admin/RentalController
 *
 * Rentals oversight: view every rental item (any seller, published or not),
 * unpublish/restore an item, and inspect any booking. Gated by
 * `marketplace.manage`, host-gated, audited. Seller item CRUD + booking
 * lifecycle stay in the commerce controllers.
 */
export default class AdminRentalController extends BaseController {
  /** Every rental item; `?category=`, `?sellerId=`, `?status=published|unpublished`. */
  async items() {
    const status = this.query.status ? String(this.query.status) : null
    const paginator = await RentalItem.query()
      .when(this.query.category, (q) => q.where({ category: String(this.query.category) }))
      .when(this.query.sellerId, (q) => q.where({ sellerId: String(this.query.sellerId) }))
      .when(status === 'published', (q) => q.where({ published: true }))
      .when(status === 'unpublished', (q) => q.where({ published: false }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new AdminRentalItemCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Inspect a single item with its bookings + active booked windows. */
  async item() {
    const item = await RentalItem.query().findOrFail(String(this.params.rental))

    const bookings = (
      await Rental.query()
        .where({ itemId: item.id })
        .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
        .get()
    ).all()

    item.setAttribute(
      'bookings',
      bookings.map((b) => new RentalResource(b).toObject()),
    )
    item.setAttribute('bookedWindows', await bookedWindowsFor(item.id))

    return new AdminRentalItemResource(item).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Hide an item from the rental catalog. */
  async unpublish() {
    const item = await RentalItem.query().findOrFail(String(this.params.rental))

    await item.fill({ published: false }).save()
    await recordAdminAction(this.ctx, {
      action: 'rental-item.unpublish',
      targetType: 'RentalItem',
      targetId: item.id,
    })

    return {
      status: 'success',
      message: 'Rental item unpublished',
      code: 200,
      data: { id: item.id },
    }
  }

  /** Restore a hidden item. */
  async publish() {
    const item = await RentalItem.query().findOrFail(String(this.params.rental))

    await item.fill({ published: true }).save()
    await recordAdminAction(this.ctx, {
      action: 'rental-item.publish',
      targetType: 'RentalItem',
      targetId: item.id,
    })

    return { status: 'success', message: 'Rental item published', code: 200, data: { id: item.id } }
  }

  /** Every booking; `?status=`, `?sellerId=`, `?clientId=`. */
  async bookings() {
    const paginator = await Rental.query()
      .when(this.query.status, (q) => q.where({ status: String(this.query.status) }))
      .when(this.query.sellerId, (q) => q.where({ sellerId: String(this.query.sellerId) }))
      .when(this.query.clientId, (q) => q.where({ clientId: String(this.query.clientId) }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new RentalCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Inspect any single booking. */
  async booking() {
    const rental = await Rental.query()
      .where({ id: String(this.params.rental) })
      .first()

    if (!rental) throw new RequestException('Rental not found', 404)

    return new RentalResource(rental).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }
}

import { hydrateMedia, syncMedia } from 'src/app/support/media'

import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { Dispute } from '@app/models/Dispute'
import { DisputeMessage } from '@app/models/DisputeMessage'
import DisputeResource from 'src/app/http/resources/DisputeResource'
import { Job } from '@app/models/Job'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { can } from 'src/app/support/permissions'
import { recordAdminAction } from 'src/app/support/admin-audit'

const CATEGORIES = [
  'late-delivery',
  'wrong-size-or-fit',
  'quality-issue',
  'damaged-or-defective',
  'no-show',
  'refund-request',
  'other',
]
const CLOSED_STATUSES = ['resolved-refund', 'resolved-no-action', 'closed']

/**
 * DisputeController
 *
 * Dispute threads on orders and rentals: a participant opens one (moving the
 * order to `disputed`), participants post messages, and an admin resolves it.
 */
export default class DisputeController extends BaseController {
  /** The dispute on an order, if any (participants only). */
  async forOrder() {
    const order = await this.resolveOrder()

    await this.assertParticipant(order)

    const dispute = await Dispute.query().where({ orderId: order.id }).first()

    if (!dispute) return { status: 'success', message: 'OK', code: 200, data: null }

    return this.respond(dispute)
  }

  /** A dispute by its own id (its two parties, or an admin who resolves disputes). */
  async show() {
    const dispute = await this.resolveDispute()
    const party = await this.partyFor(dispute)

    if (!party && !(await can(this.ctx.req.user!, 'disputes.resolve')))
      throw new RequestException('You are not a party to this dispute', 403)

    return this.respond(dispute)
  }

  /** Open a dispute (participant). One per order. */
  async open() {
    const order = await this.resolveOrder()
    const role = await this.assertParticipant(order)

    if (order.status === 'pending_payment')
      throw new RequestException('An unpaid order can be cancelled instead of disputed', 422)

    const existing = await Dispute.query().where({ orderId: order.id }).first()

    if (existing) throw new RequestException('A dispute already exists for this order', 409)

    const data = await this.validate({
      category: ['required', `in:${CATEGORIES.join(',')}`],
      body: ['required', 'string'],
      photos: ['nullable', 'array'],
    })
    const user = await User.query().find(this.userId())

    const { dispute, message } = await Dispute.transaction(async () => {
      const opened = await Dispute.open({
        orderId: order.id,
        openedBy: role,
        openedById: this.userId(),
        authorName: String(user?.getAttribute('name') ?? ''),
        category: data.category,
        body: data.body,
      })

      await order.fill({ status: 'disputed' }).save()

      return opened
    })

    // `photos` are uploaded-media ids, attached to the opening message.
    await this.attachPhotos(message.id, data.photos)

    return this.respond(dispute, 'Dispute opened', 201)
  }

  /** Post a message to an open dispute (participant). */
  async postMessage() {
    const dispute = await this.resolveDispute()
    const role = await this.partyFor(dispute)

    if (!role) throw new RequestException('You are not a party to this dispute', 403)

    if (CLOSED_STATUSES.includes(dispute.status))
      throw new RequestException('This dispute is closed', 422)

    const data = await this.validate({
      body: ['required', 'string'],
      photos: ['nullable', 'array'],
    })
    const user = await User.query().find(this.userId())

    const message = await new DisputeMessage()
      .fill({
        disputeId: dispute.id,
        party: role,
        authorId: this.userId(),
        authorName: String(user?.getAttribute('name') ?? ''),
        body: data.body,
      })
      .save()

    await this.attachPhotos(message.id, data.photos)

    return this.respond(dispute, 'Message posted', 201)
  }

  /** Resolve a dispute (admin only). */
  async resolve() {
    const dispute = await this.resolveDispute()

    if (CLOSED_STATUSES.includes(dispute.status))
      throw new RequestException('This dispute is already resolved', 422)

    const data = await this.validate({
      outcome: ['required', 'in:refund,no-action'],
      notes: ['required', 'string'],
      refundAmount: ['nullable', 'integer', 'min:0', 'max:2147483647'],
    })
    const status = data.outcome === 'refund' ? 'resolved-refund' : 'resolved-no-action'
    const admin = await User.query().find(this.userId())

    await Dispute.transaction(async () => {
      await dispute
        .fill({
          status,
          resolution: data.notes,
          refundAmount: data.outcome === 'refund' ? (data.refundAmount ?? null) : null,
        })
        .save()
      await new DisputeMessage()
        .fill({
          disputeId: dispute.id,
          party: 'admin',
          authorId: this.userId(),
          authorName: String(admin?.getAttribute('name') ?? 'Admin'),
          body: data.notes,
          statusChange: status,
        })
        .save()
    })
    await recordAdminAction(this.ctx, {
      action: 'dispute.resolve',
      targetType: 'Dispute',
      targetId: dispute.id,
      meta: {
        outcome: data.outcome,
        status,
        refundAmount: data.outcome === 'refund' ? (data.refundAmount ?? null) : null,
      },
    })

    return this.respond(dispute, 'Dispute resolved')
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }

  private async resolveOrder(): Promise<Job> {
    return Job.query().findOrFail(String(this.params.job))
  }

  private async resolveDispute(): Promise<Dispute> {
    return Dispute.query().findOrFail(String(this.params.dispute))
  }

  /** The user's side of a dispute, through its order or its rental. */
  private async partyFor(dispute: Dispute): Promise<'client' | 'provider' | null> {
    if (dispute.rentalId) return dispute.rentalPartyFor(this.userId())

    if (!dispute.orderId) return null

    return this.orderPartyFor(await Job.query().findOrFail(dispute.orderId))
  }

  /** Returns the user's participant role on the order, or throws 403. */
  private async assertParticipant(order: Job): Promise<'client' | 'provider'> {
    const role = await this.orderPartyFor(order)

    if (!role) throw new RequestException('You are not a participant in this order', 403)

    return role
  }

  private async orderPartyFor(order: Job): Promise<'client' | 'provider' | null> {
    const userId = this.userId()
    const clientProfile = await ClientProfile.query().where({ userId }).first()

    if (clientProfile && order.clientId === clientProfile.id) return 'client'

    const tailorProfile = await this.activeTailorProfile()

    if (tailorProfile && order.providerId === tailorProfile.id) return 'provider'

    return null
  }

  /** Attach uploaded-media ids (photos) to a dispute message. */
  private async attachPhotos(messageId: string, photos: unknown): Promise<void> {
    await syncMedia({
      attachableType: 'DisputeMessage',
      attachableId: messageId,
      collection: 'photos',
      mediaIds: Array.isArray(photos) ? photos.map(String) : [],
      ownerId: this.userId(),
    })
  }

  private async respond(dispute: Dispute, message = 'OK', code = 200) {
    await dispute.load({
      messages: (q: { orderBy: (o: unknown) => unknown }) => q.orderBy({ createdAt: 'asc' }),
    } as never)
    const messages = ((dispute.getAttribute('messages') as { all?: () => unknown[] })?.all?.() ??
      []) as never[]

    await hydrateMedia(messages, 'DisputeMessage', 'photos', 'photoUrls')
    const resource = new DisputeResource(dispute).additional({
      status: 'success',
      message,
      code,
    })

    return code === 200 ? resource : resource.response().setStatusCode(code)
  }
}

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { ClientProfile } from '@app/models/ClientProfile'
import { DirectSewRequest } from '@app/models/DirectSewRequest'
import { Job } from '@app/models/Job'
import { quoteGarmentDelivery } from 'src/app/support/garment-delivery'
import { RequestException } from '@arkstack/common'
import TailorInboxCollection from 'src/app/http/resources/TailorInboxCollection'
import TailorInboxResource from 'src/app/http/resources/TailorInboxResource'
import { RequestedDesigns } from 'src/app/support/requested-designs'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'
import { assertOwner } from 'src/app/http/authorization'
import { awardGamification } from 'src/app/support/gamification/award'
import { createOrder } from 'src/app/support/create-order'
import { notify } from 'src/app/support/events'
import { perPage } from '@arkstack/common'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * TailorInboxController
 *
 * Tailor side of direct sew requests. Lists incoming requests for the
 * authenticated tailor and drives the accept/decline/reply state machine.
 * Cancelled requests are hidden from the inbox. Backs the frontend
 * `tailorInboxApi`.
 */
export default class TailorInboxController extends BaseController {
  /** Incoming requests for the tailor, newest first, excluding cancelled. */
  async index() {
    const query = DirectSewRequest.query()
      .with(['client', 'fashionId'])
      .whereKey('providerId', this.userId())
      .whereKeyNot('status', 'cancelled')
      .when(this.query.status, (q) => q.whereKey('status', String(this.query.status) as never))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

    const paginator = await query.paginate(perPage(this.query))

    await RequestedDesigns.hydrateRequests(paginator.data.all())

    return new TailorInboxCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * @param directSewRequest
   */
  @Bind()
  async show(directSewRequest: DirectSewRequest) {
    assertOwner(directSewRequest.providerId, this.userId())
    await directSewRequest.load(['client', 'fashionId'])

    return this.respond(directSewRequest)
  }

  /**
   * @param directSewRequest
   */
  @Bind()
  async accept(directSewRequest: DirectSewRequest) {
    assertOwner(directSewRequest.providerId, this.userId())
    if (directSewRequest.status !== 'pending') {
      throw new RequestException(`Cannot accept a ${directSewRequest.status} request`, 422)
    }

    const needsQuote = directSewRequest.needsQuote()
    const data = await this.validate({
      price: [needsQuote ? 'required' : 'nullable', 'integer', 'min:1', 'max:2147483647'],
    })
    const price = needsQuote ? Number(data.price) : Number(directSewRequest.budgetAmount)

    await DirectSewRequest.transaction(async () => {
      await directSewRequest.fill({ status: 'accepted' }).save()
      const order = await this.createOrderFromRequest(directSewRequest, price)

      if (order) await directSewRequest.fill({ orderId: order.id }).save()
    })
    await directSewRequest.load(['client', 'fashionId'])
    await this.emitResponseEvents(directSewRequest, 'accepted')

    return this.respond(directSewRequest)
  }

  /**
   * A tailor responded to a direct request (accept/decline/reply): notify the
   * client and credit the tailor's "respond to a request" quest. Idempotent on
   * the request id + outcome.
   */
  private async emitResponseEvents(
    request: DirectSewRequest,
    outcome: 'accepted' | 'declined' | 'replied',
  ): Promise<void> {
    await awardGamification(this.userId(), {
      type: 'request-responded',
      key: `request-responded:${request.id}`,
    })

    // `reply` sends its own (message-bearing) notification; accept/declined notify here.
    if (outcome !== 'replied') {
      await notify({
        userId: request.clientId,
        recipientRole: 'client',
        type: outcome === 'accepted' ? 'REQUEST_ACCEPTED' : 'REQUEST_DECLINED',
        title: outcome === 'accepted' ? 'Request accepted' : 'Request declined',
        description:
          outcome === 'accepted'
            ? 'A tailor accepted your sew request. Pay to start your order.'
            : 'A tailor declined your sew request.',
        meta: { requestId: request.id, orderId: request.orderId ?? null, side: 'client' },
        dedupeKey: `request-${outcome}:${request.id}`,
      })
    }
  }

  /** Turn an accepted direct request into a canonical order awaiting the client's payment. */
  private async createOrderFromRequest(
    request: DirectSewRequest,
    price: number,
  ): Promise<Job | null> {
    const tailorProfile = await TailorProfile.query().where({ userId: request.providerId }).first()

    if (!tailorProfile) return null

    const clientProfile = await ClientProfile.query().where({ userId: request.clientId }).first()
    const client = await User.query().find(request.clientId)
    const tailor = await User.query().find(request.providerId)
    const design = await RequestedDesigns.forRequest(request)
    const description = request.designReference?.description
    const delivery = await quoteGarmentDelivery(
      request.clientId,
      tailorProfile.id,
      request.deliveryAddressId ?? null,
    )

    return createOrder({
      title: design?.title || description?.slice(0, 40) || 'Custom sew order',
      price,
      clientProfileId: clientProfile?.id ?? null,
      tailorProfileId: tailorProfile.id,
      clientName: (client?.getAttribute('name') as string) ?? null,
      providerName: (tailor?.getAttribute('name') as string) ?? null,
      promisedDays: this.promisedDays(request),
      hardStopDate: request.desiredDeliveryDate
        ? new Date(request.desiredDeliveryDate).toISOString()
        : null,
      deliveryAddressId: delivery.addressId,
      deliveryAddress: delivery.snapshot,
      deliveryFee: delivery.fee,
    })
  }

  private promisedDays(request: DirectSewRequest): number {
    if (request.desiredDeliveryDate) {
      const days = Math.ceil(
        (new Date(request.desiredDeliveryDate).getTime() - Date.now()) / DAY_MS,
      )

      if (days > 0) return days
    }

    return 14
  }

  /**
   * @param directSewRequest
   */
  @Bind()
  async decline(directSewRequest: DirectSewRequest) {
    const result = await this.transition(directSewRequest, { status: 'declined' }, 'decline')

    await this.emitResponseEvents(directSewRequest, 'declined')

    return result
  }

  /**
   * Reply without committing: the request stays pending but the inbox surfaces
   * it as "replied".
   *
   * @param directSewRequest
   */
  @Bind()
  async reply(directSewRequest: DirectSewRequest) {
    const data = await this.validate({ message: ['required', 'string', 'min:1'] })

    const result = await this.transition(
      directSewRequest,
      { providerRepliedAt: new Date(), providerReplyMessage: String(data.message) },
      'reply',
    )

    // Let the client know there are questions to answer.
    await notify({
      userId: directSewRequest.clientId,
      recipientRole: 'client',
      type: 'REQUEST_REPLY',
      title: 'Tailor replied to your request',
      description: String(data.message).slice(0, 140),
      meta: { requestId: directSewRequest.id, side: 'client' },
    })
    await this.emitResponseEvents(directSewRequest, 'replied')

    return result
  }

  /**
   * Apply a tailor command, guarding that the request is still pending (only
   * pending requests can be accepted, declined, or replied to).
   */
  private async transition(
    request: DirectSewRequest,
    changes: Record<string, unknown>,
    action: string,
  ) {
    assertOwner(request.providerId, this.userId())

    if (request.status !== 'pending') {
      throw new RequestException(`Cannot ${action} a ${request.status} request`, 422)
    }

    await request.fill(changes).save()
    await request.load(['client', 'fashionId'])

    return this.respond(request)
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }

  private async respond(request: DirectSewRequest) {
    await RequestedDesigns.hydrateRequests([request])

    return new TailorInboxResource(request).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }
}

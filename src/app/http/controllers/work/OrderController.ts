import { avatarUrlOf } from '@app/support/media'
import {
  DELIVERED_STAGE,
  PROVIDER_ADVANCEABLE,
  REVIEW_STAGE,
  stageIndex,
} from 'src/app/support/orders'
import { hydrateMedia, syncMedia } from 'src/app/support/media'
import { notify, recordActivity } from 'src/app/support/events'

import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { Job } from '@app/models/Job'
import OrderCollection from 'src/app/http/resources/OrderCollection'
import { OrderMilestone } from '@app/models/OrderMilestone'
import OrderResource from 'src/app/http/resources/OrderResource'
import { QueryBuilder } from 'arkormx'
import { RequestException } from '@arkstack/common'
import { RequestedDesigns } from 'src/app/support/requested-designs'
import { TailorProfile } from '@app/models/TailorProfile'
import { awardGamification } from 'src/app/support/gamification/award'
import { createGarmentShipment } from 'src/app/support/create-shipment'
import { milestoneLabel } from 'src/app/support/orders'
import { orderParticipantUserIds } from 'src/app/support/order-participants'
import { perPage } from '@arkstack/common'
import { recomputeProviderReliability } from 'src/app/support/reliability'

/** Sewing complete: the garment exists and can be collected. */
const SEWING_STAGE = 'sewing-in-progress'

/**
 * OrderController
 *
 * Participant-scoped order list/detail plus the order lifecycle commands: the
 * tailor advances milestones; the client confirms receipt. The order is the
 * canonical [[Job]].
 */
export default class OrderController extends BaseController {
  /** Orders the authenticated user participates in (as client or tailor). */
  async index() {
    const { clientProfile, tailorProfile } = await this.profiles()

    // Scope to ONE side, chosen by the active profile's role. A person who
    // holds BOTH a client and a tailor profile must not have the two scopes
    // AND-ed together (`clientId = X AND providerId = Y`), which returned an
    // empty list — the active-profile header decides which side is served.
    const providerSide = this.activeRole() === 'tailor'
    const scoped = providerSide
      ? tailorProfile
      : this.activeRole() === 'client'
        ? clientProfile
        : null

    if (!scoped) {
      return new OrderCollection([]).additional({
        status: 'success',
        message: 'OK',
        code: 200,
      })
    }

    const query = this.withRelations<Job>(Job.query())
      .when(providerSide, (q) => q.where({ providerId: tailorProfile!.id }))
      .when(!providerSide, (q) => q.where({ clientId: clientProfile!.id }))
      .when(this.query.status, (q) => q.where({ status: String(this.query.status) }))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

    const paginator = await query.paginate(perPage(this.query))

    await this.hydrateTailorAvatars(paginator.data.all())
    await RequestedDesigns.hydrateOrders(paginator.data.all())

    return new OrderCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Set each order's `tailorAvatar` from its tailor profile (batched, one query). */
  private async hydrateTailorAvatars(orders: Job[]): Promise<void> {
    const providerIds = [
      ...new Set(orders.map((order) => order.providerId).filter(Boolean) as string[]),
    ]

    if (!providerIds.length) return

    const profiles = (
      await TailorProfile.query().whereIn('id', providerIds).with('avatarMedia').get()
    ).all()
    const avatarOf = new Map(
      await Promise.all(
        profiles.map(async (profile) => [String(profile.id), await avatarUrlOf(profile)] as const),
      ),
    )

    for (const order of orders) {
      order.setAttribute(
        'tailorAvatar',
        order.providerId ? (avatarOf.get(String(order.providerId)) ?? null) : null,
      )
    }
  }

  async show() {
    const order = await this.resolveOrder()

    await this.assertParticipant(order)

    return this.respond(await this.loadOrder(order))
  }

  /** Advance the order to its next milestone (tailor). */
  async advance() {
    const order = await this.resolveOrder()
    const { tailorProfile } = await this.profiles()

    if (!tailorProfile || order.providerId !== tailorProfile.id) {
      throw new RequestException('Only the assigned tailor can update this order', 403)
    }

    if (order.status !== 'active') {
      throw new RequestException(
        order.status === 'pending_payment'
          ? 'This order starts once the client has paid'
          : `Cannot update a ${order.status} order`,
        422,
      )
    }

    const data = await this.validate({
      stage: ['required', `in:${PROVIDER_ADVANCEABLE.join(',')}`],
      note: ['nullable', 'string'],
      photos: ['nullable', 'array'],
    })

    const milestone = await OrderMilestone.query()
      .where({ orderId: order.id, stage: data.stage })
      .firstOrFail()

    if (!milestone.reachedAt) {
      if (stageIndex(data.stage) !== stageIndex(order.currentStage ?? 'request-accepted') + 1) {
        throw new RequestException('Milestones must be completed in order', 422)
      }

      const now = new Date().toISOString()

      await Job.transaction(async () => {
        await milestone.fill({ reachedAt: now, note: data.note ?? null }).save()
        const changes: Record<string, unknown> = { currentStage: data.stage }

        if (data.stage === DELIVERED_STAGE) changes.deliveredDate = now
        await order.fill(changes).save()
      })
      // `photos` are uploaded-media ids, attached to the milestone.
      await syncMedia({
        attachableType: 'OrderMilestone',
        attachableId: milestone.id,
        collection: 'photos',
        mediaIds: Array.isArray(data.photos) ? data.photos.map(String) : [],
        ownerId: this.ctx.req.user!.id,
      })
      await this.emitMilestoneEvents(order, String(data.stage), milestone.id)

      // §8.z: the garment is ready once sewing completes, so its delivery run is
      // created here — as a DRAFT. It is not offered to riders until the tailor
      // calls request-pickup, because the record exists before the item is
      // physically in a bag by the door.
      if (data.stage === SEWING_STAGE) await createGarmentShipment(order)
    }

    return this.respond(await this.loadOrder(order), 'Milestone updated')
  }

  /** Tailor advanced a milestone: credit the tailor, notify the client. */
  private async emitMilestoneEvents(order: Job, stage: string, milestoneId: string): Promise<void> {
    const label = milestoneLabel(stage)

    await recordActivity({
      userId: this.ctx.req.user!.id,
      type: 'MILESTONE_UPDATED',
      title: 'Milestone updated',
      description: `You marked "${order.title}" as ${label.toLowerCase()}`,
      icon: 'progress',
      meta: { orderId: order.id, stage, side: 'provider' },
      dedupeKey: `milestone:${milestoneId}`,
    })
    await awardGamification(this.ctx.req.user!.id, {
      type: 'milestone-updated',
      key: `milestone-updated:${milestoneId}`,
    })

    const { clientUserId } = await orderParticipantUserIds(order)

    if (clientUserId) {
      await notify({
        userId: clientUserId,
        recipientRole: 'client',
        type: 'MILESTONE_UPDATED',
        title: 'Order progress',
        description: `"${order.title}" is now ${label.toLowerCase()}.`,
        meta: { orderId: order.id, stage, side: 'client' },
        dedupeKey: `milestone:${milestoneId}`,
      })
    }
  }

  /** Confirm receipt (client). Completes the order once delivered. */
  async markReceived() {
    const order = await this.resolveOrder()
    const { clientProfile } = await this.profiles()

    if (!clientProfile || order.clientId !== clientProfile.id) {
      throw new RequestException('Only the client can confirm receipt', 403)
    }

    if (order.currentStage !== DELIVERED_STAGE && order.status !== 'completed') {
      throw new RequestException('This order has not been delivered yet', 422)
    }

    if (order.status !== 'completed') {
      const now = new Date().toISOString()

      await Job.transaction(async () => {
        await OrderMilestone.query()
          .where({ orderId: order.id, stage: REVIEW_STAGE })
          .update({ reachedAt: now })
        await order.fill({ currentStage: REVIEW_STAGE, status: 'completed' }).save()
      })
      // Completion changes the tailor's on-time record.
      if (order.providerId) await recomputeProviderReliability(order.providerId)
      await this.emitCompletionEvents(order)
    }

    return this.respond(await this.loadOrder(order), 'Delivery confirmed')
  }

  /** Client confirmed receipt: credit + notify the tailor, record for the client. */
  private async emitCompletionEvents(order: Job): Promise<void> {
    await recordActivity({
      userId: this.ctx.req.user!.id,
      type: 'ORDER_COMPLETED',
      title: 'Order completed',
      description: `You confirmed receipt of "${order.title}"`,
      icon: 'check',
      meta: { orderId: order.id, side: 'client' },
      dedupeKey: `order-completed:${order.id}`,
    })

    const { providerUserId } = await orderParticipantUserIds(order)

    if (providerUserId) {
      await awardGamification(providerUserId, {
        type: 'order-completed',
        key: `order-completed:${order.id}`,
        meta: { onTime: true },
      })
      await notify({
        userId: providerUserId,
        recipientRole: 'tailor',
        type: 'ORDER_COMPLETED',
        title: 'Order completed',
        description: `The client confirmed receipt of "${order.title}".`,
        meta: { orderId: order.id, side: 'provider' },
        dedupeKey: `order-completed:${order.id}`,
      })
    }
  }

  /** Cancel an active or unpaid order (either participant). */
  async cancel() {
    const order = await this.resolveOrder()
    const { clientProfile, tailorProfile } = await this.profiles()

    if (order.clientId !== clientProfile?.id && order.providerId !== tailorProfile?.id) {
      throw new RequestException('You are not a participant in this order', 403)
    }

    if (order.status !== 'active' && order.status !== 'pending_payment')
      throw new RequestException('Only active or unpaid orders can be cancelled', 422)

    await order.fill({ status: 'cancelled' }).save()
    await this.emitCancellationEvents(order)

    return this.respond(await this.loadOrder(order), 'Order cancelled')
  }

  /** Notify whichever participant did not cancel the order. */
  private async emitCancellationEvents(order: Job): Promise<void> {
    const actor = this.ctx.req.user!.id
    const { clientUserId, providerUserId } = await orderParticipantUserIds(order)
    const recipientId = actor === clientUserId ? providerUserId : clientUserId

    if (!recipientId) return

    const side = recipientId === providerUserId ? 'provider' : 'client'

    await notify({
      userId: recipientId,
      recipientRole: side === 'provider' ? 'tailor' : 'client',
      type: 'ORDER_CANCELLED',
      title: 'Order cancelled',
      description: `"${order.title}" was cancelled.`,
      meta: { orderId: order.id, side },
      dedupeKey: `order-cancelled:${order.id}`,
    })
  }

  /** Resolve the bound order from the route param (avoids route-model binding). */
  private async resolveOrder(): Promise<Job> {
    return Job.query().findOrFail(String(this.params.job))
  }

  private withRelations<T>(query: QueryBuilder<T>) {
    return query
      .with('fashionId' as never)
      .with('review' as never)
      .with({
        milestones: (q: { orderBy: (o: unknown) => unknown }) => q.orderBy({ position: 'asc' }),
      } as never)
  }

  private async loadOrder(order: Job): Promise<Job> {
    await order.load('fashionId')
    await order.load({
      milestones: (q: { orderBy: (o: unknown) => unknown }) => q.orderBy({ position: 'asc' }),
    } as never)
    await order.load('extensions')
    await order.load('review')
    await order.loadDirectRequest()

    const milestones = ((order.getAttribute('milestones') as { all?: () => unknown[] })?.all?.() ??
      []) as never[]

    await hydrateMedia(milestones, 'OrderMilestone', 'photos', 'photoUrls')
    await this.hydrateTailorAvatars([order])
    await RequestedDesigns.hydrateOrders([order])

    return order
  }

  private async profiles() {
    const userId = this.ctx.req.user!.id

    return {
      clientProfile: await ClientProfile.query().where({ userId }).first(),
      tailorProfile: await this.activeTailorProfile(),
    }
  }

  private async assertParticipant(order: Job) {
    const { clientProfile, tailorProfile } = await this.profiles()

    if (order.clientId === clientProfile?.id || order.providerId === tailorProfile?.id) return

    throw new RequestException('You are not a participant in this order', 403)
  }

  private respond(order: Job, message = 'OK') {
    return new OrderResource(order).additional({
      status: 'success',
      message,
      code: 200,
    })
  }
}

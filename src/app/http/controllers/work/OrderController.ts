import { CREATOR_ADVANCEABLE, DELIVERED_STAGE, REVIEW_STAGE, stageIndex } from 'src/app/support/orders'

import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { Job } from '@app/models/Job'
import OrderCollection from 'src/app/http/resources/OrderCollection'
import { OrderMilestone } from '@app/models/OrderMilestone'
import OrderResource from 'src/app/http/resources/OrderResource'
import { QueryBuilder } from 'arkormx'
import { RequestException } from '@arkstack/common'
import { awardGamification } from 'src/app/support/gamification/award'
import { hydrateMedia, syncMedia } from 'src/app/support/media'
import { milestoneLabel } from 'src/app/support/orders'
import { notify, recordActivity } from 'src/app/support/events'
import { orderParticipantUserIds } from 'src/app/support/order-participants'
import { perPage } from '@arkstack/common'
import { recomputeCreatorReliability } from 'src/app/support/reliability'

/**
 * OrderController
 *
 * Participant-scoped order list/detail plus the order lifecycle commands: the
 * creator advances milestones; the client confirms receipt. The order is the
 * canonical [[Job]].
 */
export default class OrderController extends BaseController {
    /** Orders the authenticated user participates in (as client or creator). */
    async index () {
        const { clientProfile, creatorProfile } = await this.profiles()
        if (!clientProfile && !creatorProfile) {
            return new OrderCollection([]).additional({ status: 'success', message: 'OK', code: 200 })
        }

        // A user holds a single role, so exactly one of these scopes applies.
        const query = this.withRelations<Job>(Job.query())
            .when(clientProfile, q => q.where({ clientId: clientProfile!.id }))
            .when(creatorProfile, q => q.where({ creatorId: creatorProfile!.id }))
            .when(this.query.status, q => q.where({ status: String(this.query.status) }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        const paginator = await query.paginate(perPage(this.query))
        await this.hydrateCreatorAvatars(paginator.data.all())

        return new OrderCollection(paginator).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    /** Set each order's `creatorAvatar` from its creator profile (batched, one query). */
    private async hydrateCreatorAvatars (orders: Job[]): Promise<void> {
        const creatorIds = [...new Set(orders.map(order => order.creatorId).filter(Boolean) as string[])]
        if (!creatorIds.length) return

        const profiles = (await CreatorProfile.query().whereIn('id', creatorIds).with('avatarMedia').get()).all()
        const avatarOf = new Map(profiles.map(profile => [
            String(profile.id),
            ((profile.getAttribute('avatarMedia') as { url?: string } | null)?.url) ?? null,
        ]))

        for (const order of orders) {
            order.setAttribute('creatorAvatar', order.creatorId ? (avatarOf.get(String(order.creatorId)) ?? null) : null)
        }
    }

    async show () {
        const order = await this.resolveOrder()
        await this.assertParticipant(order)

        return this.respond(await this.loadOrder(order))
    }

    /** Advance the order to its next milestone (creator). */
    async advance () {
        const order = await this.resolveOrder()
        const { creatorProfile } = await this.profiles()
        if (!creatorProfile || order.creatorId !== creatorProfile.id) {
            throw new RequestException('Only the assigned creator can update this order', 403)
        }

        const data = await this.validate({
            stage: ['required', `in:${CREATOR_ADVANCEABLE.join(',')}`],
            note: ['nullable', 'string'],
            photos: ['nullable', 'array'],
        })

        const milestone = await OrderMilestone.query().where({ orderId: order.id, stage: data.stage }).firstOrFail()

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
                attachableType: 'OrderMilestone', attachableId: milestone.id, collection: 'photos',
                mediaIds: Array.isArray(data.photos) ? data.photos.map(String) : [], ownerId: this.ctx.req.user!.id,
            })
            await this.emitMilestoneEvents(order, String(data.stage), milestone.id)
        }

        return this.respond(await this.loadOrder(order), 'Milestone updated')
    }

    /** Creator advanced a milestone: credit the creator, notify the client. */
    private async emitMilestoneEvents (order: Job, stage: string, milestoneId: string): Promise<void> {
        const label = milestoneLabel(stage)
        await recordActivity({
            userId: this.ctx.req.user!.id,
            type: 'MILESTONE_UPDATED',
            title: 'Milestone updated',
            description: `You marked "${order.title}" as ${label.toLowerCase()}`,
            icon: 'progress',
            meta: { orderId: order.id, stage, side: 'creator' },
            dedupeKey: `milestone:${milestoneId}`,
        })
        await awardGamification(this.ctx.req.user!.id, { type: 'milestone-updated', key: `milestone-updated:${milestoneId}` })

        const { clientUserId } = await orderParticipantUserIds(order)
        if (clientUserId) {
            await notify({
                userId: clientUserId,
                type: 'MILESTONE_UPDATED',
                title: 'Order progress',
                description: `"${order.title}" is now ${label.toLowerCase()}.`,
                meta: { orderId: order.id, stage, side: 'client' },
                dedupeKey: `milestone:${milestoneId}`,
            })
        }
    }

    /** Confirm receipt (client). Completes the order once delivered. */
    async markReceived () {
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
                await OrderMilestone.query().where({ orderId: order.id, stage: REVIEW_STAGE }).update({ reachedAt: now })
                await order.fill({ currentStage: REVIEW_STAGE, status: 'completed' }).save()
            })
            // Completion changes the creator's on-time record.
            if (order.creatorId) await recomputeCreatorReliability(order.creatorId)
            await this.emitCompletionEvents(order)
        }

        return this.respond(await this.loadOrder(order), 'Delivery confirmed')
    }

    /** Client confirmed receipt: credit + notify the creator, record for the client. */
    private async emitCompletionEvents (order: Job): Promise<void> {
        await recordActivity({
            userId: this.ctx.req.user!.id,
            type: 'ORDER_COMPLETED',
            title: 'Order completed',
            description: `You confirmed receipt of "${order.title}"`,
            icon: 'check',
            meta: { orderId: order.id, side: 'client' },
            dedupeKey: `order-completed:${order.id}`,
        })

        const { creatorUserId } = await orderParticipantUserIds(order)
        if (creatorUserId) {
            await awardGamification(creatorUserId, { type: 'order-completed', key: `order-completed:${order.id}`, meta: { onTime: true } })
            await notify({
                userId: creatorUserId,
                type: 'ORDER_COMPLETED',
                title: 'Order completed',
                description: `The client confirmed receipt of "${order.title}".`,
                meta: { orderId: order.id, side: 'creator' },
                dedupeKey: `order-completed:${order.id}`,
            })
        }
    }

    /** Cancel an active order (either participant). */
    async cancel () {
        const order = await this.resolveOrder()
        const { clientProfile, creatorProfile } = await this.profiles()
        if (order.clientId !== clientProfile?.id && order.creatorId !== creatorProfile?.id) {
            throw new RequestException('You are not a participant in this order', 403)
        }
        if (order.status !== 'active') throw new RequestException('Only active orders can be cancelled', 422)

        await order.fill({ status: 'cancelled' }).save()
        await this.emitCancellationEvents(order)

        return this.respond(await this.loadOrder(order), 'Order cancelled')
    }

    /** Notify whichever participant did not cancel the order. */
    private async emitCancellationEvents (order: Job): Promise<void> {
        const actor = this.ctx.req.user!.id
        const { clientUserId, creatorUserId } = await orderParticipantUserIds(order)
        const recipientId = actor === clientUserId ? creatorUserId : clientUserId
        if (!recipientId) return

        const side = recipientId === creatorUserId ? 'creator' : 'client'
        await notify({
            userId: recipientId,
            type: 'ORDER_CANCELLED',
            title: 'Order cancelled',
            description: `"${order.title}" was cancelled.`,
            meta: { orderId: order.id, side },
            dedupeKey: `order-cancelled:${order.id}`,
        })
    }

    /** Resolve the bound order from the route param (avoids route-model binding). */
    private async resolveOrder (): Promise<Job> {
        return Job.query().findOrFail(String(this.params.job))
    }

    private withRelations<T> (query: QueryBuilder<T>) {
        return query
            .with('fashionId' as never)
            .with('review' as never)
            .with({ milestones: (q: { orderBy: (o: unknown) => unknown }) => q.orderBy({ position: 'asc' }) } as never)
    }

    private async loadOrder (order: Job): Promise<Job> {
        await order.load('fashionId')
        await order.load({ milestones: (q: { orderBy: (o: unknown) => unknown }) => q.orderBy({ position: 'asc' }) } as never)
        await order.load('extensions')
        await order.load('review')

        const milestones = ((order.getAttribute('milestones') as { all?: () => unknown[] })?.all?.() ?? []) as never[]
        await hydrateMedia(milestones, 'OrderMilestone', 'photos', 'photoUrls')
        await this.hydrateCreatorAvatars([order])

        return order
    }

    private async profiles () {
        const userId = this.ctx.req.user!.id

        return {
            clientProfile: await ClientProfile.query().where({ userId }).first(),
            creatorProfile: await CreatorProfile.query().where({ userId }).first(),
        }
    }

    private async assertParticipant (order: Job) {
        const { clientProfile, creatorProfile } = await this.profiles()
        if (order.clientId === clientProfile?.id || order.creatorId === creatorProfile?.id) return

        throw new RequestException('You are not a participant in this order', 403)
    }

    private respond (order: Job, message = 'OK') {
        return new OrderResource(order).additional({ status: 'success', message, code: 200 })
    }
}

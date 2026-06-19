import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { ClientProfile } from '@app/models/ClientProfile'
import CreatorInboxCollection from 'src/app/http/resources/CreatorInboxCollection'
import CreatorInboxResource from 'src/app/http/resources/CreatorInboxResource'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { DirectSewRequest } from '@app/models/DirectSewRequest'
import { Job } from '@app/models/Job'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { assertOwner } from 'src/app/http/authorization'
import { awardGamification } from 'src/app/support/gamification/award'
import { createOrder } from 'src/app/support/create-order'
import { notify, recordActivity } from 'src/app/support/events'
import { perPage } from '@arkstack/common'

const DAY_MS = 24 * 60 * 60 * 1000

/**
 * CreatorInboxController
 *
 * Creator side of direct sew requests. Lists incoming requests for the
 * authenticated creator and drives the accept/decline/reply state machine.
 * Cancelled requests are hidden from the inbox. Backs the frontend
 * `creatorInboxApi`.
 */
export default class CreatorInboxController extends BaseController {
    /** Incoming requests for the creator, newest first, excluding cancelled. */
    async index () {
        const query = DirectSewRequest.query()
            .with(['client', 'fashionId'])
            .whereKey('creatorId', this.userId())
            .whereKeyNot('status', 'cancelled')
            .when(this.query.status, q => q.whereKey('status', String(this.query.status) as never))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        return new CreatorInboxCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    /**
     * @param directSewRequest
     */
    @Bind()
    async show (directSewRequest: DirectSewRequest) {
        assertOwner(directSewRequest.creatorId, this.userId())
        await directSewRequest.load(['client', 'fashionId'])

        return this.respond(directSewRequest)
    }

    /**
     * @param directSewRequest
     */
    @Bind()
    async accept (directSewRequest: DirectSewRequest) {
        assertOwner(directSewRequest.creatorId, this.userId())
        if (directSewRequest.status !== 'pending') {
            throw new RequestException(`Cannot accept a ${directSewRequest.status} request`, 422)
        }

        await DirectSewRequest.transaction(async () => {
            await directSewRequest.fill({ status: 'accepted' }).save()
            const order = await this.createOrderFromRequest(directSewRequest)
            if (order) await directSewRequest.fill({ orderId: order.id }).save()
        })
        await directSewRequest.load(['client', 'fashionId'])
        await this.emitResponseEvents(directSewRequest, 'accepted')

        return this.respond(directSewRequest)
    }

    /**
     * A creator responded to a direct request (accept/decline/reply): notify the
     * client and credit the creator's "respond to a request" quest. Idempotent on
     * the request id + outcome.
     */
    private async emitResponseEvents (request: DirectSewRequest, outcome: 'accepted' | 'declined' | 'replied'): Promise<void> {
        await awardGamification(this.userId(), { type: 'request-responded', key: `request-responded:${request.id}` })

        // `reply` sends its own (message-bearing) notification; accept/declined notify here.
        if (outcome !== 'replied') {
            await notify({
                userId: request.clientId,
                type: outcome === 'accepted' ? 'REQUEST_ACCEPTED' : 'REQUEST_DECLINED',
                title: outcome === 'accepted' ? 'Request accepted' : 'Request declined',
                description: outcome === 'accepted'
                    ? 'A creator accepted your sew request.'
                    : 'A creator declined your sew request.',
                meta: { requestId: request.id },
                dedupeKey: `request-${outcome}:${request.id}`,
            })
        }
    }

    /** Turn an accepted direct request into a canonical order. */
    private async createOrderFromRequest (request: DirectSewRequest): Promise<Job | null> {
        const creatorProfile = await CreatorProfile.query().where({ userId: request.creatorId }).first()
        if (!creatorProfile) return null

        const clientProfile = await ClientProfile.query().where({ userId: request.clientId }).first()
        const client = await User.query().find(request.clientId)
        const creator = await User.query().find(request.creatorId)
        const description = request.designReference?.description

        return createOrder({
            title: (description?.slice(0, 40)) || 'Custom sew order',
            price: request.budgetKind === 'fixed' ? (request.budgetAmount ?? null) : null,
            clientProfileId: clientProfile?.id ?? null,
            creatorProfileId: creatorProfile.id,
            clientName: (client?.getAttribute('name') as string) ?? null,
            creatorName: (creator?.getAttribute('name') as string) ?? null,
            promisedDays: this.promisedDays(request),
            hardStopDate: request.desiredDeliveryDate ? new Date(request.desiredDeliveryDate).toISOString() : null,
        })
    }

    private promisedDays (request: DirectSewRequest): number {
        if (request.desiredDeliveryDate) {
            const days = Math.ceil((new Date(request.desiredDeliveryDate).getTime() - Date.now()) / DAY_MS)
            if (days > 0) return days
        }

        return 14
    }

    /**
     * @param directSewRequest
     */
    @Bind()
    async decline (directSewRequest: DirectSewRequest) {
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
    async reply (directSewRequest: DirectSewRequest) {
        const data = await this.validate({ message: ['required', 'string', 'min:1'] })

        const result = await this.transition(
            directSewRequest,
            { creatorRepliedAt: new Date(), creatorReplyMessage: String(data.message) },
            'reply',
        )

        // Let the client know there are questions to answer.
        await notify({
            userId: directSewRequest.clientId,
            type: 'REQUEST_REPLY',
            title: 'Creator replied to your request',
            description: String(data.message).slice(0, 140),
            meta: { requestId: directSewRequest.id },
        })
        await this.emitResponseEvents(directSewRequest, 'replied')

        return result
    }

    /**
     * Apply a creator command, guarding that the request is still pending (only
     * pending requests can be accepted, declined, or replied to).
     */
    private async transition (request: DirectSewRequest, changes: Record<string, unknown>, action: string) {
        assertOwner(request.creatorId, this.userId())

        if (request.status !== 'pending') {
            throw new RequestException(`Cannot ${action} a ${request.status} request`, 422)
        }

        await request.fill(changes).save()
        await request.load(['client', 'fashionId'])

        return this.respond(request)
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }

    private respond (request: DirectSewRequest) {
        return new CreatorInboxResource(request).additional({ status: 'success', message: 'OK', code: 200 })
    }
}

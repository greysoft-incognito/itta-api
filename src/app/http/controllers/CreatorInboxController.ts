import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import CreatorInboxCollection from 'src/app/http/resources/CreatorInboxCollection'
import CreatorInboxResource from 'src/app/http/resources/CreatorInboxResource'
import { DirectSewRequest } from '@app/models/DirectSewRequest'
import { RequestException } from '@arkstack/common'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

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
            .when(this.query.status, q => q.whereKey('status', String(this.query.status)))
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
        return this.transition(directSewRequest, { status: 'accepted' }, 'accept')
    }

    /**
     * @param directSewRequest
     */
    @Bind()
    async decline (directSewRequest: DirectSewRequest) {
        return this.transition(directSewRequest, { status: 'declined' }, 'decline')
    }

    /**
     * Reply without committing: the request stays pending but the inbox surfaces
     * it as "replied".
     *
     * @param directSewRequest
     */
    @Bind()
    async reply (directSewRequest: DirectSewRequest) {
        return this.transition(directSewRequest, { creatorRepliedAt: new Date() }, 'reply')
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

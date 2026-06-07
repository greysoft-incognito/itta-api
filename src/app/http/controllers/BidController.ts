import { RequestException, perPage } from '@arkstack/common'

import { BaseController } from '@controllers/BaseController'
import { Bid } from '@app/models/Bid'
import BidCollection from 'src/app/http/resources/BidCollection'
import BidResource from 'src/app/http/resources/BidResource'
import { Bind } from 'clear-router/decorators'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { SewRequest } from '@app/models/SewRequest'
import { userRole } from 'src/app/support/roles'

/**
 * BidController
 */
export default class BidController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Bid.query().orderBy({ id: 'asc' })
        const user = this.ctx.req.user!

        if (userRole(user.role) === 'creator') {
            const profile = await CreatorProfile.query().where({ userId: user.id }).first()
            query.whereKey('creatorId', profile?.id ?? user.id)
        } else {
            const requestIds = (await SewRequest.query().where({ userId: user.id }).get())
                .all()
                .map(request => request.id)

            query.whereIn('requestId', requestIds.length ? requestIds : [user.id])
        }

        if (this.query.requestId) query.whereKey('requestId', String(this.query.requestId))
        if (this.query.viewedByClient !== undefined) query.whereKey('viewedByClient', String(this.query.viewedByClient) === 'true')

        return new BidCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Get a specific resource from the database
     * 
     * @param bid  
     */
    @Bind()
    async show (bid: Bid) {
        await this.assertParticipant(bid)

        return new BidResource(bid).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Create a new resource in the database
     * 
     * @param req 
     */
    @Bind()
    async create () {
        const data = await this.validate({
            requestId: ['required', 'string'],
            creatorId: ['required', 'string'],
            creatorName: ['required', 'string'],
            amount: ['required', 'numeric'],
            durationDays: ['required', 'integer'],
            message: ['nullable', 'string'],
            viewedByClient: ['nullable', 'boolean'],
        })
        const bid = await new Bid().fill(data).save()

        return new BidResource(bid).additional({
            status: 'success',
            message: 'New bid created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param bid 
     * @param req 
     */
    @Bind()
    async update (bid: Bid) {
        const data = await this.validate({
            requestId: ['nullable', 'string'],
            creatorId: ['nullable', 'string'],
            creatorName: ['nullable', 'string'],
            amount: ['nullable', 'numeric'],
            durationDays: ['nullable', 'integer'],
            message: ['nullable', 'string'],
            viewedByClient: ['nullable', 'boolean'],
        })
        await bid.fill(data).save()

        return new BidResource(bid).additional({
            status: 'success',
            message: 'bid updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param bid  
     */
    async destroy (bid: Bid) {
        await bid.delete()

        return this.ctx.res.status(204).send()
    }

    private async assertParticipant (bid: Bid) {
        const user = this.ctx.req.user!
        const role = userRole(user.role)

        if (role === 'creator') {
            const profile = await CreatorProfile.query().where({ userId: user.id }).first()
            if (profile?.id === bid.creatorId) return
        } else {
            const profile = await ClientProfile.query().where({ userId: user.id }).first()
            const request = await SewRequest.query().find(bid.requestId)

            if (request?.userId === user.id || profile?.userId === request?.userId) return
        }

        throw new RequestException('You are not allowed to access this bid', 403)
    }
}

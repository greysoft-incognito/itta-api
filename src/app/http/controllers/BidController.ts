import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import BidResource from 'src/app/http/resources/BidResource'
import BidCollection from 'src/app/http/resources/BidCollection'
import { Bid } from '@app/models/Bid'

/**
 * BidController
 */
export default class BidController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Bid.query().orderBy({ id: 'asc' })

        if (this.query.requestId) query.whereKey('requestId', String(this.query.requestId))
        if (this.query.viewedBySewee !== undefined) query.whereKey('viewedBySewee', String(this.query.viewedBySewee) === 'true')
        if (this.query.limit) query.limit(Number(this.query.limit))

        return new BidCollection(await query.get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param bid  
     */
     @Bind()
    async show (bid: Bid) {
        return new BidResource(bid).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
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
            fashioneerId: ['required', 'string'],
            fashioneerName: ['required', 'string'],
            amount: ['required', 'numeric'],
            durationDays: ['required', 'integer'],
            message: ['nullable', 'string'],
            viewedBySewee: ['nullable', 'boolean'],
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
            fashioneerId: ['nullable', 'string'],
            fashioneerName: ['nullable', 'string'],
            amount: ['nullable', 'numeric'],
            durationDays: ['nullable', 'integer'],
            message: ['nullable', 'string'],
            viewedBySewee: ['nullable', 'boolean'],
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
}

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import BidResource from 'src/app/http/resources/BidResource'
import BidCollection from 'src/app/http/resources/BidCollection'
import { Bid } from '@app/models/Bid'
import { Request } from '@arkstack/http'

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
    async create (req: Request) {
        const data = await Bid.query().create({
            data: req.body,
        })

        return new BidResource(data).additional({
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
    async update (req: Request, bid: Bid) {
        await bid.update({
            data: req.body,
        })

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

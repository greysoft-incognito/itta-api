import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import SewRequestResource from 'src/app/http/resources/SewRequestResource'
import SewRequestCollection from 'src/app/http/resources/SewRequestCollection'
import { SewRequest } from '@app/models/SewRequest'
import { Request } from '@arkstack/http'

/**
 * SewRequestController
 */
export default class SewRequestController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        return new SewRequestCollection(await SewRequest.query().orderBy({ id: 'asc' }).get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param sewrequest  
     */
     @Bind()
    async show (sewrequest: SewRequest) {
        return new SewRequestResource(sewrequest).additional({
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
        const data = await SewRequest.query().create({
            data: req.body,
        })

        return new SewRequestResource(data).additional({
            status: 'success',
            message: 'New sewRequest created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param sewrequest 
     * @param req 
     */
    @Bind()
    async update (req: Request, sewrequest: SewRequest) {
        await sewrequest.update({
            data: req.body,
        })

        return new SewRequestResource(sewrequest).additional({
            status: 'success',
            message: 'sewRequest updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param sewrequest  
     */
    async destroy (sewrequest: SewRequest) {
        await sewrequest.delete()

        return this.ctx.res.status(204).send()
    }
}

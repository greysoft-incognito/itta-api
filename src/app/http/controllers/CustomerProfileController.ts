import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import CustomerProfileResource from 'src/app/http/resources/CustomerProfileResource'
import CustomerProfileCollection from 'src/app/http/resources/CustomerProfileCollection'
import { CustomerProfile } from '@app/models/CustomerProfile'
import { Request } from '@arkstack/http'

/**
 * CustomerProfileController
 */
export default class CustomerProfileController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        return new CustomerProfileCollection(await CustomerProfile.query().orderBy({ id: 'asc' }).get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param customerprofile  
     */
     @Bind()
    async show (customerprofile: CustomerProfile) {
        return new CustomerProfileResource(customerprofile).additional({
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
        const data = await CustomerProfile.query().create({
            data: req.body,
        })

        return new CustomerProfileResource(data).additional({
            status: 'success',
            message: 'New customerProfile created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param customerprofile 
     * @param req 
     */
    @Bind()
    async update (req: Request, customerprofile: CustomerProfile) {
        await customerprofile.update({
            data: req.body,
        })

        return new CustomerProfileResource(customerprofile).additional({
            status: 'success',
            message: 'customerProfile updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param customerprofile  
     */
    async destroy (customerprofile: CustomerProfile) {
        await customerprofile.delete()

        return this.ctx.res.status(204).send()
    }
}

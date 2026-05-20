import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import CustomerProfileResource from 'src/app/http/resources/CustomerProfileResource'
import CustomerProfileCollection from 'src/app/http/resources/CustomerProfileCollection'
import { CustomerProfile } from '@app/models/CustomerProfile'

/**
 * CustomerProfileController
 */
export default class CustomerProfileController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = CustomerProfile.query().orderBy({ id: 'asc' })

        if (this.ctx.req.user) query.whereKey('userId', this.ctx.req.user.id)

        return new CustomerProfileCollection(await query.get()).additional({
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
    async create () {
        const data = await this.validate({
            name: ['required', 'string'],
            location: ['required', 'string'],
            email: ['nullable', 'email'],
            avatarUrl: ['nullable', 'string'],
            rating: ['nullable', 'numeric'],
            measurementCode: ['nullable', 'string'],
            gender: ['nullable', 'string'],
            birthday: ['nullable', 'string'],
            countryRegion: ['nullable', 'string'],
        })
        const customerProfile = await new CustomerProfile().fill({
            ...data,
            userId: this.ctx.req.user!.id,
        }).save()

        return new CustomerProfileResource(customerProfile).additional({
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
    async update (customerprofile: CustomerProfile) {
        const data = await this.validate({
            name: ['nullable', 'string'],
            location: ['nullable', 'string'],
            email: ['nullable', 'email'],
            avatarUrl: ['nullable', 'string'],
            rating: ['nullable', 'numeric'],
            measurementCode: ['nullable', 'string'],
            gender: ['nullable', 'string'],
            birthday: ['nullable', 'string'],
            countryRegion: ['nullable', 'string'],
        })
        await customerprofile.fill(data).save()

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

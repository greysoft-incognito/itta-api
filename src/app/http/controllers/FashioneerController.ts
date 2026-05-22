import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Fashioneer } from 'src/app/models/Fashioneer'
import FashioneerCollection from 'src/app/http/resources/FashioneerCollection'
import FashioneerResource from 'src/app/http/resources/FashioneerResource'

/**
 * FashioneerController
 */
export default class FashioneerController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Fashioneer.query()
            .when(this.query.userId, q => q.whereKey('userId', String(this.query.userId)))
            .when(this.query.filter === 'top', q => {
                return q
                    .whereHas('jobs', (jobQuery) => jobQuery.whereKey('status', 'completed'))
                    .withCount('jobs')
                    .orderBy({ rating: 'desc', jobsCount: 'desc' })
            }, q => {
                return q.orderBy({ createdAt: 'asc' })
            })

        return new FashioneerCollection(await query.get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param fashioneer  
     */
    @Bind()
    async show (fashioneer: Fashioneer) {
        console.log(fashioneer, 'fashioneer')

        return new FashioneerResource(fashioneer).additional({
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
            userId: ['nullable', 'string'],
            name: ['required', 'string'],
            location: ['required', 'string'],
            email: ['nullable', 'email'],
            avatarUrl: ['nullable', 'string'],
            rating: ['nullable', 'numeric'],
            specialties: ['nullable', 'array'],
            serviceInfo: ['nullable', 'string'],
            verified: ['nullable', 'boolean'],
        })
        const fashioneer = await new Fashioneer().fill(data).save()

        return new FashioneerResource(fashioneer).additional({
            status: 'success',
            message: 'New fashioneer created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param fashioneer 
     * @param req 
     */
    @Bind()
    async update (fashioneer: Fashioneer) {
        const data = await this.validate({
            userId: ['nullable', 'string'],
            name: ['nullable', 'string'],
            location: ['nullable', 'string'],
            email: ['nullable', 'email'],
            avatarUrl: ['nullable', 'string'],
            rating: ['nullable', 'numeric'],
            specialties: ['nullable', 'array'],
            serviceInfo: ['nullable', 'string'],
            verified: ['nullable', 'boolean'],
        })
        await fashioneer.fill(data).save()

        return new FashioneerResource(fashioneer).additional({
            status: 'success',
            message: 'Fashioneer updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param fashioneerprofile  
     */
    async destroy (fashioneer: Fashioneer) {
        await fashioneer.delete()

        return this.ctx.res.status(204).send()
    }
}

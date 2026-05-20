import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { FashioneerProfile } from '@app/models/FashioneerProfile'
import FashioneerProfileCollection from 'src/app/http/resources/FashioneerProfileCollection'
import FashioneerProfileResource from 'src/app/http/resources/FashioneerProfileResource'

/**
 * FashioneerProfileController
 */
export default class FashioneerProfileController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = FashioneerProfile.query()
            .when(this.query.filter === 'top', q => {
                return q
                    .whereHas('jobs', (jobQuery) => jobQuery.whereKey('status', 'completed'))
                    .withCount('jobs')
                    .orderBy({ rating: 'desc', jobsCount: 'desc' })
            }, q => {
                return q.orderBy({ createdAt: 'asc' })
            })

        return new FashioneerProfileCollection(await query.get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param fashioneerprofile  
     */
    @Bind()
    async show (fashioneerprofile: FashioneerProfile) {
        return new FashioneerProfileResource(fashioneerprofile).additional({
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
        const fashioneerProfile = await new FashioneerProfile().fill(data).save()

        return new FashioneerProfileResource(fashioneerProfile).additional({
            status: 'success',
            message: 'New fashioneerProfile created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param fashioneerprofile 
     * @param req 
     */
    @Bind()
    async update (fashioneerprofile: FashioneerProfile) {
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
        await fashioneerprofile.fill(data).save()

        return new FashioneerProfileResource(fashioneerprofile).additional({
            status: 'success',
            message: 'fashioneerProfile updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param fashioneerprofile  
     */
    async destroy (fashioneerprofile: FashioneerProfile) {
        await fashioneerprofile.delete()

        return this.ctx.res.status(204).send()
    }
}

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import CreatorProfileCollection from 'src/app/http/resources/CreatorProfileCollection'
import CreatorProfileResource from 'src/app/http/resources/CreatorProfileResource'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

/**
 * CreatorProfileController
 */
export default class CreatorProfileController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = CreatorProfile.query()
            .when(this.query.userId, q => q.whereKey('userId', String(this.query.userId)))
            .when(this.query.filter === 'top', q => {
                return q
                    .whereHas('jobs', (jobQuery) => jobQuery.whereKey('status', 'completed'))
                    .withCount('jobs')
                    .orderBy({ rating: 'desc', jobsCount: 'desc' })
            }, q => {
                return q.orderBy({ createdAt: 'asc' })
            })

        return new CreatorProfileCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Get a specific resource from the database
     * 
     * @param creatorProfile
     */
    @Bind()
    async show (creatorProfile: CreatorProfile) {
        return new CreatorProfileResource(creatorProfile).additional({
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
            name: ['required', 'string'],
            location: ['required', 'string'],
            email: ['nullable', 'email'],
            avatarUrl: ['nullable', 'string'],
            specialties: ['nullable', 'array'],
            serviceInfo: ['nullable', 'string'],
        })
        const creatorProfile = await new CreatorProfile().fill({
            ...data,
            userId: this.ctx.req.user!.id,
        }).save()

        return new CreatorProfileResource(creatorProfile).additional({
            status: 'success',
            message: 'Creator profile created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param creatorProfile
     * @param req 
     */
    @Bind()
    async update (creatorProfile: CreatorProfile) {
        assertOwner(creatorProfile.userId, this.ctx.req.user!.id)

        const data = await this.validate({
            name: ['nullable', 'string'],
            location: ['nullable', 'string'],
            email: ['nullable', 'email'],
            avatarUrl: ['nullable', 'string'],
            specialties: ['nullable', 'array'],
            serviceInfo: ['nullable', 'string'],
        })
        await creatorProfile.fill(data).save()

        return new CreatorProfileResource(creatorProfile).additional({
            status: 'success',
            message: 'Creator profile updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param creatorProfile
     */
    async destroy (creatorProfile: CreatorProfile) {
        assertOwner(creatorProfile.userId, this.ctx.req.user!.id)

        await creatorProfile.delete()

        return this.ctx.res.status(204).send()
    }
}

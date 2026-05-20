import { Activity } from '@app/models/Activity'
import ActivityCollection from 'src/app/http/resources/ActivityCollection'
import ActivityResource from 'src/app/http/resources/ActivityResource'
import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Request } from 'clear-router'

/**
 * ActivityController
 */
export default class ActivityController extends BaseController {
    /**
     * Get all resources from the database
     */
    @Bind()
    async index (req: Request) {
        const query = Activity.query().where({ userId: req.user!.id }).orderBy({ createdAt: 'desc' })

        return new ActivityCollection(
            await query.get()
        ).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     *
     * @param activity
     */
    @Bind()
    async show (activity: Activity) {
        return new ActivityResource(activity).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Create a new resource in the database
     */
    @Bind()
    async create () {
        const data = await this.validate({
            type: ['required', 'string'],
            title: ['required', 'string'],
            description: ['nullable', 'string'],
            icon: ['nullable', 'string'],
            meta: ['nullable', 'object'],
        })
        const activity = await new Activity().fill({
            ...data,
            userId: this.ctx.req.user!.id,
        }).save()

        return new ActivityResource(activity).additional({
            status: 'success',
            message: 'Activity created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     *
     * @param activity
     */
    @Bind()
    async update (activity: Activity) {
        const data = await this.validate({
            type: ['nullable', 'string'],
            title: ['nullable', 'string'],
            description: ['nullable', 'string'],
            icon: ['nullable', 'string'],
            meta: ['nullable', 'object'],
        })
        await activity.fill(data).save()

        return new ActivityResource(activity).additional({
            status: 'success',
            message: 'Activity updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     *
     * @param activity
     */
    @Bind()
    async destroy (activity: Activity) {
        await activity.delete()

        return this.ctx.res.status(204).send()
    }
}

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { SewRequest } from '@app/models/SewRequest'
import SewRequestCollection from 'src/app/http/resources/SewRequestCollection'
import SewRequestResource from 'src/app/http/resources/SewRequestResource'

/**
 * SewRequestController
 */
export default class SewRequestController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = SewRequest.query().orderBy({ id: 'asc' })
        const user = this.ctx.req.user!

        if (user.role === 'customer') query.whereKey('userId', user.id)
        if (this.query.status) query.whereKey('status', String(this.query.status))
        if (this.query.excludeStatus) query.whereKeyNot('status', String(this.query.excludeStatus))
        if (this.query.limit) query.limit(Number(this.query.limit))

        return new SewRequestCollection(await query.get()).additional({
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
    async create () {
        const data = await this.validate({
            title: ['required', 'string'],
            notes: ['nullable', 'string'],
            images: ['nullable', 'array'],
            attachedDesignIds: ['nullable', 'array'],
            attachedFabricId: ['nullable', 'string'],
            attachedFabricTag: ['nullable', 'string'],
            attachedFabricImage: ['nullable', 'string'],
            fabricIntent: ['nullable', 'string'],
            fabric: ['nullable', 'string'],
            color: ['nullable', 'string'],
            occasion: ['nullable', 'string'],
            budgetMin: ['nullable', 'numeric'],
            budgetMax: ['nullable', 'numeric'],
            status: ['required', 'in:open,matched,closed'],
            location: ['nullable', 'string'],
        })

        const sewRequest = await new SewRequest().fill({
            ...data,
            userId: this.ctx.req.user!.id,
        }).save()

        return new SewRequestResource(sewRequest).additional({
            status: 'success',
            message: 'Your Sew Request was successfully sent',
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
    async update (sewrequest: SewRequest) {
        const data = await this.validate({
            title: ['nullable', 'string'],
            notes: ['nullable', 'string'],
            images: ['nullable', 'array'],
            attachedDesignIds: ['nullable', 'array'],
            attachedFabricId: ['nullable', 'string'],
            attachedFabricTag: ['nullable', 'string'],
            attachedFabricImage: ['nullable', 'string'],
            fabricIntent: ['nullable', 'string'],
            fabric: ['nullable', 'string'],
            color: ['nullable', 'string'],
            occasion: ['nullable', 'string'],
            budgetMin: ['nullable', 'numeric'],
            budgetMax: ['nullable', 'numeric'],
            status: ['nullable', 'in:open,matched,closed'],
            location: ['nullable', 'string'],
        })
        await sewrequest.fill(data).save()

        return new SewRequestResource(sewrequest).additional({
            status: 'success',
            message: 'Your Sew Request was successfully updated',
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

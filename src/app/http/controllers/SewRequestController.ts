import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { SewRequest } from '@app/models/SewRequest'
import SewRequestCollection from 'src/app/http/resources/SewRequestCollection'
import SewRequestResource from 'src/app/http/resources/SewRequestResource'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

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

        query.whereKey('userId', user.id)
        if (this.query.status) query.whereKey('status', String(this.query.status))
        if (this.query.excludeStatus) query.whereKeyNot('status', String(this.query.excludeStatus))

        return new SewRequestCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Get a specific resource from the database
     * 
     * @param sewrequest  
     */
    @Bind()
    async show (sewrequest: SewRequest) {
        assertOwner(sewrequest.userId, this.ctx.req.user!.id)

        return new SewRequestResource(sewrequest).additional({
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
            budgetMin: ['nullable', 'integer', 'min:0', 'max:2147483647'],
            budgetMax: ['nullable', 'integer', 'min:0', 'max:2147483647'],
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
        assertOwner(sewrequest.userId, this.ctx.req.user!.id)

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
            budgetMin: ['nullable', 'integer', 'min:0', 'max:2147483647'],
            budgetMax: ['nullable', 'integer', 'min:0', 'max:2147483647'],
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
        assertOwner(sewrequest.userId, this.ctx.req.user!.id)

        await sewrequest.delete()

        return this.ctx.res.status(204).send()
    }
}

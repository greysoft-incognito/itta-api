import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { ClientProfile } from '@app/models/ClientProfile'
import ClientProfileCollection from 'src/app/http/resources/ClientProfileCollection'
import ClientProfileResource from 'src/app/http/resources/ClientProfileResource'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

/**
 * ClientProfileController
 */
export default class ClientProfileController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = ClientProfile.query().orderBy({ id: 'asc' })

        if (this.ctx.req.user) query.whereKey('userId', this.ctx.req.user.id)

        return new ClientProfileCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Get a specific resource from the database
     * 
     * @param client
     */
    @Bind()
    async show (client: ClientProfile) {
        assertOwner(client.userId, this.ctx.req.user!.id)

        return new ClientProfileResource(client).additional({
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
            measurementCode: ['nullable', 'string'],
            gender: ['nullable', 'string'],
            birthday: ['nullable', 'string'],
            countryRegion: ['nullable', 'string'],
        })
        const client = await new ClientProfile().fill({
            ...data,
            userId: this.ctx.req.user!.id,
        }).save()

        return new ClientProfileResource(client).additional({
            status: 'success',
            message: 'Client profile created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param client
     * @param req 
     */
    @Bind()
    async update (client: ClientProfile) {
        assertOwner(client.userId, this.ctx.req.user!.id)

        const data = await this.validate({
            name: ['nullable', 'string'],
            location: ['nullable', 'string'],
            email: ['nullable', 'email'],
            avatarUrl: ['nullable', 'string'],
            measurementCode: ['nullable', 'string'],
            gender: ['nullable', 'string'],
            birthday: ['nullable', 'string'],
            countryRegion: ['nullable', 'string'],
        })
        await client.fill(data).save()

        return new ClientProfileResource(client).additional({
            status: 'success',
            message: 'Client profile updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param client
     */
    async destroy (client: ClientProfile) {
        assertOwner(client.userId, this.ctx.req.user!.id)

        await client.delete()

        return this.ctx.res.status(204).send()
    }
}

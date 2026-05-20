import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import FabricResource from 'src/app/http/resources/FabricResource'
import FabricCollection from 'src/app/http/resources/FabricCollection'
import { Fabric } from '@app/models/Fabric'

/**
 * FabricController
 */
export default class FabricController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Fabric.query().orderBy({ id: 'asc' })

        if (this.query.userId) query.whereKey('userId', String(this.query.userId))
        if (this.query.tag) query.whereKey('tag', String(this.query.tag))
        if (this.query.search) query.whereLike('name', String(this.query.search))
        if (this.query.isBookmarked !== undefined) query.whereKey('isBookmarked', String(this.query.isBookmarked) === 'true')
        if (this.query.limit) query.limit(Number(this.query.limit))

        return new FabricCollection(await query.get()).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param fabric  
     */
     @Bind()
    async show (fabric: Fabric) {
        return new FabricResource(fabric).additional({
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
            userId: ['required', 'string'],
            name: ['required', 'string'],
            tag: ['required', 'string'],
            imageUrl: ['nullable', 'string'],
            pricePerUnit: ['nullable', 'numeric'],
            tags: ['nullable', 'array'],
            description: ['nullable', 'string'],
            isBookmarked: ['nullable', 'boolean'],
        })
        const fabric = await new Fabric().fill(data).save()

        return new FabricResource(fabric).additional({
            status: 'success',
            message: 'New fabric created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param fabric 
     * @param req 
     */
    @Bind()
    async update (fabric: Fabric) {
        const data = await this.validate({
            userId: ['nullable', 'string'],
            name: ['nullable', 'string'],
            tag: ['nullable', 'string'],
            imageUrl: ['nullable', 'string'],
            pricePerUnit: ['nullable', 'numeric'],
            tags: ['nullable', 'array'],
            description: ['nullable', 'string'],
            isBookmarked: ['nullable', 'boolean'],
        })
        await fabric.fill(data).save()

        return new FabricResource(fabric).additional({
            status: 'success',
            message: 'fabric updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param fabric  
     */
    async destroy (fabric: Fabric) {
        await fabric.delete()

        return this.ctx.res.status(204).send()
    }
}

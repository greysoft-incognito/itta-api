import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Design } from '@app/models/Design'
import DesignCollection from 'src/app/http/resources/DesignCollection'
import DesignResource from 'src/app/http/resources/DesignResource'
import { HttpContext } from 'clear-router/types/express'
import { perPage } from '@arkstack/common'

/**
 * DesignController
 */
export default class DesignController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index ({ req }: HttpContext) {
        const userId = req.user?.id
        const category = String(this.query.category ?? '').toLowerCase()

        const query = Design.query()
            .when(category && category !== 'kids', q => q.whereIn('audience', [category, 'unisex']))
            .when(category && category === 'kids', q => q.where({ audience: 'kids' }))
            .when(this.query.tag, q => q.where({ tag: this.query.tag }))
            .when(this.query.userId, q => q.where({ userId: this.query.userId }))
            .when(this.query.fashioneerId, q => q.where({ userId: this.query.fashioneerId }))
            .when(this.query.search, q => q.whereLike('title', String(this.query.search)))
            .when(this.query.location, q => q.whereKey('location', String(this.query.location)))
            .when(this.query.isBookmarked, q => q.whereHas('likes', lq => lq.whereKey('userId', userId)))
            .orderBy({ id: 'asc' })

        return new DesignCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        }).response().setStatusCode(200)
    }

    /**
     * Get a specific resource from the database
     * 
     * @param design  
     */
    @Bind()
    async show (design: Design) {
        return new DesignResource(design).additional({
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
            title: ['required', 'string'],
            price: ['required', 'numeric'],
            imageUrl: ['nullable', 'string'],
            imageRatio: ['nullable', 'numeric'],
            rating: ['nullable', 'numeric'],
            sewedCount: ['nullable', 'integer'],
            audience: ['nullable', 'in:men,women,kids,unisex'],
            location: ['nullable', 'string'],
            category: ['nullable', 'string'],
            sizes: ['nullable', 'array'],
            tag: ['nullable', 'string'],
            description: ['nullable', 'string'],
            images: ['nullable', 'array'],
            designerName: ['nullable', 'string'],
        })
        const design = await new Design().fill(data).save()

        return new DesignResource(design).additional({
            status: 'success',
            message: 'New design created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific resource in the database
     * 
     * @param design 
     * @param req 
     */
    @Bind()
    async update (design: Design) {
        const data = await this.validate({
            userId: ['nullable', 'string'],
            title: ['nullable', 'string'],
            price: ['nullable', 'numeric'],
            imageUrl: ['nullable', 'string'],
            imageRatio: ['nullable', 'numeric'],
            rating: ['nullable', 'numeric'],
            sewedCount: ['nullable', 'integer'],
            audience: ['nullable', 'in:men,women,kids,unisex'],
            location: ['nullable', 'string'],
            category: ['nullable', 'string'],
            sizes: ['nullable', 'array'],
            tag: ['nullable', 'string'],
            description: ['nullable', 'string'],
            images: ['nullable', 'array'],
            designerName: ['nullable', 'string'],
        })
        await design.fill(data).save()

        return new DesignResource(design).additional({
            status: 'success',
            message: 'design updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific resource from the database
     * 
     * @param design  
     */
    async destroy (design: Design) {
        await design.delete()

        return this.ctx.res.status(204).send()
    }
}

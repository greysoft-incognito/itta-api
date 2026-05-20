import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Design } from '@app/models/Design'
import DesignCollection from 'src/app/http/resources/DesignCollection'
import DesignResource from 'src/app/http/resources/DesignResource'

/**
 * DesignController
 */
export default class DesignController extends BaseController {
    /**
     * Get all resource from the database
     */
    async index () {
        const query = Design.query().orderBy({ id: 'asc' })
        const category = String(this.query.category ?? '').toLowerCase()

        if (this.query.userId) query.whereKey('userId', String(this.query.userId))
        if (this.query.search) query.whereLike('title', String(this.query.search))
        if (this.query.isBookmarked !== undefined) query.whereKey('isBookmarked', String(this.query.isBookmarked) === 'true')
        if (category === 'men') query.whereIn('audience', ['men', 'unisex'])
        else if (category === 'women') query.whereIn('audience', ['women', 'unisex'])
        else if (category === 'kids') query.whereKey('audience', 'kids')
        else if (this.query.category) query.whereKey('category', String(this.query.category))
        if (this.query.tag) query.whereKey('tag', String(this.query.tag))
        if (this.query.location) query.whereKey('location', String(this.query.location))
        if (this.query.limit) query.limit(Number(this.query.limit))

        return new DesignCollection(await query.get()).additional({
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
            isBookmarked: ['nullable', 'boolean'],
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
            isBookmarked: ['nullable', 'boolean'],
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

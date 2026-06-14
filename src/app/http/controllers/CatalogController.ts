import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Catalog } from '@app/models/Catalog'
import CatalogCollection from 'src/app/http/resources/CatalogCollection'
import CatalogResource from 'src/app/http/resources/CatalogResource'
import DesignCollection from 'src/app/http/resources/DesignCollection'
import { Design } from '@app/models/Design'
import { HttpContext } from 'clear-router/types/express'
import { Request } from '@arkstack/http'
import { User } from 'src/app/models/User'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

/**
 * CatalogController
 */
export default class CatalogController extends BaseController {
    /**
     * Get all catalogs from the database
     */
    async index (_ctx: HttpContext) {
        const query = Catalog.query()
            .with('fashionId')
            .withCount('designs')
            .when(this.query.userId, q => q.where({ userId: this.query.userId }))
            .when(this.query.creatorId, q => q.where({ userId: this.query.creatorId }))
            .when(this.query.visibility, q => q.where({ visibility: String(this.query.visibility) }))
            .when(this.query.search, q => q.whereLike('name', String(this.query.search)))
            .orderBy({ id: 'asc' })

        return new CatalogCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Get a specific catalog with its designs
     *
     * @param catalog
     */
    @Bind()
    async show (catalog: Catalog) {
        await catalog.loadCount('designs')
        await catalog.load('fashionId')
        await catalog.load({
            designs: (q: any) => q.with('fashionId').orderBy({ id: 'asc' }),
        } as never)

        return new CatalogResource(catalog).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * List the designs that belong to a catalog
     *
     * @param catalog
     */
    @Bind()
    async designs (catalog: Catalog) {
        const query = Design.query()
            .with('fashionId')
            .where({ catalogId: catalog.id })
            .orderBy({ id: 'asc' })

        return new DesignCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Create a new catalog in the database
     *
     * @param req
     */
    @Bind()
    async create (req: Request<User>) {
        const data = await this.validate({
            name: ['required', 'string'],
            visibility: ['nullable', 'in:public,premium'],
            previewSwatches: ['nullable', 'array'],
        })
        const user = req.user!

        const catalog = await Catalog.transaction(async () => {
            return await user.catalogs().make({
                ...data,
                visibility: data.visibility ?? 'public',
            }).save()
        })

        await catalog.load('fashionId')

        return new CatalogResource(catalog).additional({
            status: 'success',
            message: 'New catalog created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a specific catalog in the database
     *
     * @param catalog
     * @param req
     */
    @Bind()
    async update (catalog: Catalog, req: Request<User>) {
        assertOwner(catalog.userId, req.user!.id)

        const data = await this.validate({
            name: ['nullable', 'string'],
            visibility: ['nullable', 'in:public,premium'],
            previewSwatches: ['nullable', 'array'],
        })
        await catalog.fill(data).save()
        await catalog.loadCount('designs')
        await catalog.load('fashionId')

        return new CatalogResource(catalog).additional({
            status: 'success',
            message: 'catalog updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a specific catalog from the database
     *
     * @param catalog
     * @param req
     */
    @Bind()
    async destroy (catalog: Catalog, req: Request<User>) {
        assertOwner(catalog.userId, req.user!.id)

        await catalog.delete()

        return this.ctx.res.status(204).send()
    }
}

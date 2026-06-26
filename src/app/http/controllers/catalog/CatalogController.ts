import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Catalog } from '@app/models/Catalog'
import CatalogCollection from 'src/app/http/resources/CatalogCollection'
import CatalogResource from 'src/app/http/resources/CatalogResource'
import DesignCollection from 'src/app/http/resources/DesignCollection'
import { Design } from '@app/models/Design'
import { HttpContext } from 'clear-router/types/express'
import { Request } from '@arkstack/http'
import { RequestException } from '@arkstack/common'
import { User } from 'src/app/models/User'
import { assertOwner } from 'src/app/http/authorization'
import { FEATURE_KEYS, hasFeature } from 'src/app/support/features'
import { hydrateMedia, hydrateMediaRefs, syncMedia } from 'src/app/support/media'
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
            .when(this.query.providerId, q => q.where({ userId: this.query.providerId }))
            .when(this.query.visibility, q => q.where({ visibility: String(this.query.visibility) }))
            .when(this.query.search, q => q.whereFullText(['name'], String(this.query.search)))
            .orderBy({ id: 'asc' })

        // Suppress Design's review-stats aggregate scope: it can't be compiled
        // inside a count of the `designs` relation, and the count doesn't need it.
        const paginator = await Design.withoutGlobalScopes(() => query.paginate(perPage(this.query)))
        await hydrateMedia(paginator.data.all(), 'Catalog', 'previewSwatches', 'previewUrls')

        return new CatalogCollection(paginator).additional({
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
        await Design.withoutGlobalScopes(() => catalog.loadCount('designs'))
        await catalog.load(['fashionId', 'user.tailorProfile'])

        const locked = await this.isLocked(catalog)
        catalog.setAttribute('locked', locked)
        await hydrateMediaRefs([catalog], 'Catalog', 'previewSwatches', 'previewMedia')

        // Premium catalogs reveal name, preview swatches and design count, but
        // withhold the actual designs from viewers without Itta Plus.
        if (!locked) {
            await catalog.load({
                designs: (q: any) => q.with('fashionId').orderBy({ id: 'asc' }),
            } as never)
        }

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
        if (await this.isLocked(catalog)) {
            throw new RequestException('This catalog requires Itta Plus', 403)
        }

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
     * A premium catalog is locked for viewers who are neither its owner nor hold
     * the `premium_catalogs` feature flag (granted by an active Itta Plus plan).
     */
    private async isLocked (catalog: Catalog): Promise<boolean> {
        if (catalog.visibility !== 'premium') return false

        const viewerId = this.ctx.req.user?.id
        if (viewerId && viewerId === catalog.userId) return false

        return !(await hasFeature(viewerId, FEATURE_KEYS.PREMIUM_CATALOGS))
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
        const { previewSwatches, ...attrs } = data

        const catalog = await Catalog.transaction(async () => {
            return await user.catalogs().make({
                ...attrs,
                visibility: data.visibility ?? 'public',
            }).save()
        })

        await syncMedia({
            attachableType: 'Catalog', attachableId: catalog.id, collection: 'previewSwatches',
            mediaIds: Array.isArray(previewSwatches) ? previewSwatches.map(String) : [], ownerId: user.id,
        })
        await catalog.load('fashionId')
        await hydrateMediaRefs([catalog], 'Catalog', 'previewSwatches', 'previewMedia')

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
        const { previewSwatches, ...attrs } = data
        await catalog.fill(attrs).save()
        if (Array.isArray(previewSwatches)) {
            await syncMedia({
                attachableType: 'Catalog', attachableId: catalog.id, collection: 'previewSwatches',
                mediaIds: previewSwatches.map(String), ownerId: req.user!.id,
            })
        }
        await Design.withoutGlobalScopes(() => catalog.loadCount('designs'))
        await catalog.load('fashionId')
        await hydrateMediaRefs([catalog], 'Catalog', 'previewSwatches', 'previewMedia')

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

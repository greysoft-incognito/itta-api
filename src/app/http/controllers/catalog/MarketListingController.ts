import { BaseController } from '@controllers/BaseController'
import { Accessory } from '@app/models/Accessory'
import { Bind } from 'clear-router/decorators'
import { MarketListing } from '@app/models/MarketListing'
import MarketProductCollection from 'src/app/http/resources/MarketProductCollection'
import MarketProductResource from 'src/app/http/resources/MarketProductResource'
import { ReadyMadeProduct } from '@app/models/ReadyMadeProduct'
import { Request } from '@arkstack/http'
import { RequestException } from '@arkstack/common'
import { User } from 'src/app/models/User'
import { assertOwner } from 'src/app/http/authorization'
import { perPage } from '@arkstack/common'

type Listable = ReadyMadeProduct | Accessory

/**
 * Maps a seller-facing `kind` to its per-kind detail model and morph type.
 * `fabric` listings are managed through the fabrics endpoint, so they are
 * intentionally absent here.
 */
const KINDS = {
    'ready-made': { model: ReadyMadeProduct, morphType: 'ReadyMadeProduct' },
    accessory: { model: Accessory, morphType: 'Accessory' },
} as const

/**
 * MarketListingController
 *
 * Seller-facing CRUD over the polymorphic marketplace (mounted at
 * `/me/seller/products`). A listing is two rows written together: the per-kind
 * detail (ReadyMadeProduct / Accessory) that owns the product fields and Fashion
 * ID, and the MarketListing index that points at it and carries the columns the
 * marketplace filters/sorts/searches on. The two are written and torn down
 * together. Ownership is the seller's `users.id` on `market_listings.user_id`.
 */
export default class MarketListingController extends BaseController {
    /** GET /me/seller/products — the active seller's own listings, paginated. */
    async index () {
        const userId = this.ctx.req.user!.id

        const paginator = await MarketListing.query()
            .where({ userId })
            .with(['user', 'listable', 'listable.fashionId'])
            .orderBy({ createdAt: 'desc', id: 'asc' })
            .paginate(perPage(this.query))

        return new MarketProductCollection(paginator).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /** GET /me/seller/products/:marketListing — one of the seller's own listings. */
    @Bind()
    async show (marketListing: MarketListing, req: Request<User>) {
        assertOwner(marketListing.userId, req.user!.id)
        await marketListing.load(['user', 'listable', 'listable.fashionId'])

        return new MarketProductResource(marketListing).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Create a listing and its per-kind detail in one transaction.
     */
    @Bind()
    async create (req: Request<User>) {
        const data = await this.validate({
            kind: ['required', 'in:ready-made,accessory'],
            name: ['required', 'string'],
            category: ['nullable', 'string'],
            price: ['required', 'integer', 'min:0', 'max:2147483647'],
            sizes: ['nullable', 'array'],
            swatch: ['nullable', 'string'],
            imageUrl: ['nullable', 'string'],
            images: ['nullable', 'array'],
            variants: ['nullable', 'array'],
            sellerLocation: ['nullable', 'string'],
            targetGender: ['nullable', 'in:female,male,unisex'],
        })
        const kind = KINDS[data.kind as keyof typeof KINDS]
        const userId = req.user!.id

        const listing = await MarketListing.transaction(async () => {
            const detail: Listable = new kind.model()
            detail.fill({
                name: data.name,
                category: data.category,
                price: data.price,
                swatch: data.swatch,
                imageUrl: data.imageUrl,
                images: data.images ?? [],
                variants: data.variants ?? [],
                sellerLocation: data.sellerLocation,
                // Only ready-made details carry sizes.
                ...(detail instanceof ReadyMadeProduct ? { sizes: data.sizes ?? [] } : {}),
            })
            await detail.save()
            await detail.makeFashionId()

            return new MarketListing().fill({
                userId,
                kind: data.kind,
                listableType: kind.morphType,
                listableId: detail.id,
                name: data.name,
                category: data.category,
                price: data.price,
                sellerLocation: data.sellerLocation,
                targetGender: data.targetGender ?? null,
                soldCount: 0,
            }).save()
        })

        await listing.load(['user', 'listable', 'listable.fashionId'])

        return new MarketProductResource(listing).additional({
            status: 'success',
            message: 'New listing created successfully',
            code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Update a listing's detail and mirror the searchable columns onto the index.
     *
     * @param marketListing
     */
    @Bind()
    async update (marketListing: MarketListing, req: Request<User>) {
        assertOwner(marketListing.userId, req.user!.id)
        this.assertManageable(marketListing)

        await marketListing.load('listable')
        const detail = marketListing.getAttribute('listable') as Listable | undefined
        if (!detail) throw new RequestException('Market listing detail not found', 404)

        const data = await this.validate({
            name: ['nullable', 'string'],
            category: ['nullable', 'string'],
            price: ['nullable', 'integer', 'min:0', 'max:2147483647'],
            sizes: ['nullable', 'array'],
            swatch: ['nullable', 'string'],
            imageUrl: ['nullable', 'string'],
            images: ['nullable', 'array'],
            variants: ['nullable', 'array'],
            sellerLocation: ['nullable', 'string'],
            targetGender: ['nullable', 'in:female,male,unisex'],
        })

        // `data` only carries the keys the request actually sent, so filling the
        // detail with it leaves untouched fields alone. Accessories have no sizes.
        if (!(detail instanceof ReadyMadeProduct)) delete (data as { sizes?: unknown }).sizes
        // targetGender lives on the listing index, not the per-kind detail.
        const { targetGender, ...detailData } = data as Record<string, unknown>

        await MarketListing.transaction(async () => {
            await detail.fill(detailData).save()
            await this.syncIndex(marketListing.id, data)
        })

        const fresh = await MarketListing.query()
            .with(['user', 'listable', 'listable.fashionId'])
            .findOrFail(marketListing.id)

        return new MarketProductResource(fresh).additional({
            status: 'success',
            message: 'listing updated successfully',
            code: 202,
        }).response().setStatusCode(202)
    }

    /**
     * Delete a listing together with its per-kind detail.
     *
     * @param marketListing
     */
    @Bind()
    async destroy (marketListing: MarketListing, req: Request<User>) {
        assertOwner(marketListing.userId, req.user!.id)
        this.assertManageable(marketListing)

        await marketListing.load('listable')
        const detail = marketListing.getAttribute('listable') as Listable | undefined

        await MarketListing.transaction(async () => {
            await marketListing.delete()
            if (detail) await detail.delete()
        })

        return this.ctx.res.status(204).send()
    }

    /**
     * Mirror the columns the marketplace queries on from the detail onto the
     * index, for whichever of them the request changed. Written through the
     * query builder rather than model.save() because the bound listing carries
     * the Reviewable scope's computed rating/reviewCount, which aren't columns.
     */
    private async syncIndex (id: string, data: Record<string, unknown>) {
        const columns: Record<string, unknown> = {}
        if ('name' in data) columns.name = data.name
        if ('category' in data) columns.category = data.category
        if ('price' in data) columns.price = data.price
        if ('sellerLocation' in data) columns.sellerLocation = data.sellerLocation
        if ('targetGender' in data) columns.targetGender = data.targetGender
        if (!Object.keys(columns).length) return

        await MarketListing.withoutGlobalScopes(() => MarketListing.query().where({ id }).update(columns))
    }

    /**
     * Fabric listings are owned by the fabrics endpoint, not this controller.
     */
    private assertManageable (marketListing: MarketListing) {
        if (marketListing.kind === 'fabric') {
            throw new RequestException('Fabric listings are managed through the fabrics endpoint', 422)
        }
    }
}

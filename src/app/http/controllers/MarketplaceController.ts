import { Accessory } from '@app/models/Accessory'
import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Fabric } from '@app/models/Fabric'
import { MarketListing } from '@app/models/MarketListing'
import MarketProductCollection from 'src/app/http/resources/MarketProductCollection'
import MarketProductResource from 'src/app/http/resources/MarketProductResource'
import { ReadyMadeProduct } from '@app/models/ReadyMadeProduct'
import { RequestException } from '@arkstack/common'
import { perPage } from '@arkstack/common'

const SORTS: Record<string, Record<string, 'asc' | 'desc'>> = {
    newest: { id: 'asc' },
    'price-asc': { price: 'asc' },
    'price-desc': { price: 'desc' },
    rating: { rating: 'desc' },
    popular: { soldCount: 'desc' },
}

/**
 * MarketplaceController
 *
 * Serves the unified marketplace over the polymorphic MarketListing index.
 * Filtering, sorting and pagination run in SQL against the listing's
 * denormalized query columns; the seller is eager-loaded and the per-kind
 * `listable` detail is attached for the current page only (batched by type),
 * never by scanning the whole table into memory.
 */
export default class MarketplaceController extends BaseController {
    async index () {
        const sort = SORTS[String(this.query.sort ?? 'newest')] ?? SORTS.newest

        const query = MarketListing.query()
            .with('user')
            .when(this.query.kind && this.query.kind !== 'all', q => q.where({ kind: String(this.query.kind) }))
            .when(this.query.category && this.query.category !== 'all', q => q.where({ category: String(this.query.category) }))
            .when(this.query.location, q => q.whereRaw('"seller_location" ILIKE ?', [`%${this.query.location}%`]))
            .when(this.query.search, q => q.whereRaw('"name" ILIKE ?', [`%${this.query.search}%`]))
            .when(this.query.minPrice != null, q => q.whereRaw('"price" >= ?', [Number(this.query.minPrice)]))
            .when(this.query.maxPrice != null, q => q.whereRaw('"price" <= ?', [Number(this.query.maxPrice)]))
            .orderBy(sort)

        const paginator = await query.paginate(perPage(this.query))
        await this.attachListables(this.pageItems(paginator))

        return new MarketProductCollection(paginator).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    @Bind()
    async show (marketListing: MarketListing) {
        await marketListing.load('user')
        await this.attachListables([marketListing])

        if (new MarketProductResource(marketListing).data().name == null) {
            throw new RequestException('Market product not found', 404)
        }

        return new MarketProductResource(marketListing).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    private pageItems (paginator: { data: unknown }): MarketListing[] {
        const data = paginator.data as { all?: () => MarketListing[] } | MarketListing[]

        return Array.isArray(data) ? data : (data.all?.() ?? [])
    }

    /**
     * Resolve the per-kind detail records for the given listings in one batched
     * query per type and attach each as the `listable` relation.
     */
    private async attachListables (listings: MarketListing[]) {
        const idsByType: Record<string, string[]> = {}
        for (const listing of listings) {
            (idsByType[listing.listableType] ??= []).push(listing.listableId)
        }

        const models = new Map<string, unknown>()
        const loaders: Array<[string, typeof Fabric | typeof ReadyMadeProduct | typeof Accessory]> = [
            ['Fabric', Fabric],
            ['ReadyMadeProduct', ReadyMadeProduct],
            ['Accessory', Accessory],
        ]

        for (const [type, model] of loaders) {
            const ids = idsByType[type]
            if (!ids?.length) continue

            const rows = await (model as typeof Fabric).query().with('fashionId').whereIn('id', ids).get()
            for (const row of rows) models.set(`${type}:${row.id}`, row)
        }

        for (const listing of listings) {
            listing.setLoadedRelation('listable', models.get(`${listing.listableType}:${listing.listableId}`) ?? null)
        }
    }
}

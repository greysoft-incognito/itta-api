import { engagementScore, sqlLiteral } from 'src/app/support/engagement'

import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { MarketListing } from '@app/models/MarketListing'
import MarketProductCollection from 'src/app/http/resources/MarketProductCollection'
import MarketProductResource from 'src/app/http/resources/MarketProductResource'
import { ReadyMadeProduct } from '@app/models/ReadyMadeProduct'
import { RequestException } from '@arkstack/common'
import { perPage } from '@arkstack/common'

/** Clamp a client-supplied rail size to a sane range. */
function railLimit (value: unknown, fallback: number): number {
    const limit = Number(value)

    return Number.isFinite(limit) && limit > 0 ? Math.min(Math.floor(limit), 24) : fallback
}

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
 * Filtering, sorting, pagination and facets run in SQL against the listing's
 * denormalized query columns; the seller and per-kind `listable` detail are
 * eager loaded.
 */
export default class MarketplaceController extends BaseController {
    async index () {
        const sort = SORTS[String(this.query.sort ?? 'newest')] ?? SORTS.newest

        const query = MarketListing.query()
            .with(['user', 'listable', 'listable.fashionId'])
            .whereRaw('taken_down_at IS NULL')
            .when(this.query.kind && this.query.kind !== 'all', q => q.where({ kind: String(this.query.kind) }))
            .when(this.query.category && this.query.category !== 'all', q => q.where({ category: String(this.query.category) }))
            .when(this.query.location, q => q.whereRaw('"seller_location" ILIKE ?', [`%${this.query.location}%`]))
            .when(this.query.search, q => q.whereFullText(['name', 'category'], String(this.query.search)))
            .when(this.query.minPrice != null, q => q.whereRaw('"price" >= ?', [Number(this.query.minPrice)]))
            .when(this.query.maxPrice != null, q => q.whereRaw('"price" <= ?', [Number(this.query.maxPrice)]))
            // id tiebreak keeps every sort total-ordered and pagination stable.
            .orderBy([sort, { id: 'asc' }])

        const [paginator, facets] = await Promise.all([
            query.paginate(perPage(this.query)),
            this.buildFacets(),
        ])

        return new MarketProductCollection(paginator).additional({
            status: 'success',
            message: 'OK',
            code: 200,
            facets,
        })
    }

    /**
     * Marketplace filter options, aggregated in SQL (distinct / min / max) over
     * the full catalog so the client can offer every available filter value.
     */
    private async buildFacets () {
        // Skip the Reviewable review-stats scope: its computed subqueries can't
        // coexist with distinct/min/max aggregate selects.
        const [kinds, categories, locations, minPrice, maxPrice, sizeArrays] = await MarketListing.withoutGlobalScopes(async () => Promise.all([
            MarketListing.query().distinct().pluck('kind'),
            MarketListing.query().distinct().pluck('category'),
            MarketListing.query().distinct().pluck('sellerLocation'),
            MarketListing.query().min('price'),
            MarketListing.query().max('price'),
            ReadyMadeProduct.query().whereRaw('"sizes" is not null').pluck('sizes'),
        ]))

        const toArray = (value: unknown): unknown[] => (value as { all?: () => unknown[] })?.all?.() ?? (value as unknown[]) ?? []
        const distinctStrings = (value: unknown) => [...new Set(toArray(value).filter(Boolean).map(String))].sort()
        const sizes = [...new Set(
            toArray(sizeArrays).flatMap(entry => Array.isArray(entry) ? entry : []).map(String),
        )].sort()

        return {
            kinds: distinctStrings(kinds),
            categories: distinctStrings(categories),
            locations: distinctStrings(locations),
            sizes,
            priceRange: { min: Number(minPrice ?? 0), max: Number(maxPrice ?? 0) },
        }
    }

    /**
     * Products related to a given listing: same kind and category rank first,
     * then same kind, then the most engaging of the rest fill the rail. One
     * affinity-then-engagement ordering keeps the fallback predictable.
     *
     * @param marketListing
     */
    @Bind()
    async related (marketListing: MarketListing) {
        const kind = sqlLiteral(marketListing.kind)
        const category = marketListing.category
        const affinity = category
            ? `(case when "kind" = '${kind}' and "category" = '${sqlLiteral(category)}' then 0 when "kind" = '${kind}' then 1 else 2 end)`
            : `(case when "kind" = '${kind}' then 0 else 1 end)`

        const listings = await MarketListing.query()
            .with(['user', 'listable', 'listable.fashionId'])
            .whereNot({ id: marketListing.id })
            .addSelect(`${engagementScore('market_listings', 'MarketListing')} as "engagement"`)
            .addSelect(`${affinity} as "affinity"`)
            .orderBy([{ affinity: 'asc' }, { engagement: 'desc' }, { id: 'asc' }] as never)
            .limit(railLimit(this.query.limit, 6))
            .get()

        return new MarketProductCollection(listings).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    @Bind()
    async show (marketListing: MarketListing) {
        if (marketListing.takenDownAt) throw new RequestException('Market product not found', 404)
        await marketListing.load(['user', 'listable', 'listable.fashionId'])

        if (new MarketProductResource(marketListing).data().name == null) {
            throw new RequestException('Market product not found', 404)
        }

        return new MarketProductResource(marketListing).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }
}

import { BaseController } from '@controllers/BaseController'
import { Design } from '@app/models/Design'
import { Fabric } from '@app/models/Fabric'
import { MarketListing } from '@app/models/MarketListing'
import { ProductReview } from '@app/models/ProductReview'
import ProductReviewCollection from 'src/app/http/resources/ProductReviewCollection'
import ProductReviewResource from 'src/app/http/resources/ProductReviewResource'
import { RequestException } from '@arkstack/common'
import { perPage } from '@arkstack/common'

type Reviewable = typeof Design | typeof Fabric | typeof MarketListing

// Maps the public `:type` route segment to its model and stored morph type.
const REVIEWABLES: Record<string, { model: Reviewable, morphType: string }> = {
    design: { model: Design, morphType: 'Design' },
    fabric: { model: Fabric, morphType: 'Fabric' },
    market: { model: MarketListing, morphType: 'MarketListing' },
}

/**
 * ProductReviewController
 *
 * Customer reviews on a product, polymorphic over Design / Fabric / market
 * listing. Reviews are one-per-user (a repeat submission edits the existing
 * one), and the product's rating + review-count aggregates are recomputed on
 * every change.
 */
export default class ProductReviewController extends BaseController {
    async index () {
        const { morphType, id } = await this.resolveReviewable()

        const query = ProductReview.query()
            .with('user')
            .where({ reviewableType: morphType, reviewableId: id })
            .orderBy({ createdAt: 'desc' })

        return new ProductReviewCollection(await query.paginate(perPage(this.query))).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    async create () {
        const { model, morphType, id } = await this.resolveReviewable()
        const data = await this.validate({
            rating: ['required', 'integer', 'min:1', 'max:5'],
            body: ['nullable', 'string'],
        })
        const userId = this.ctx.req.user!.id

        const review = await ProductReview.transaction(async () => {
            const existing = await ProductReview.query()
                .where({ userId, reviewableType: morphType, reviewableId: id })
                .first()

            const review = existing
                ? await existing.fill(data).save()
                : await new ProductReview().fill({
                    ...data,
                    userId,
                    reviewableType: morphType,
                    reviewableId: id,
                }).save()

            await this.recomputeAggregates(model, morphType, id)

            return review
        })

        await review.load('user')

        return new ProductReviewResource(review).additional({
            status: 'success',
            message: 'Review submitted',
            code: 201,
        }).response().setStatusCode(201)
    }

    async destroy () {
        const { model, morphType, id } = await this.resolveReviewable()

        const review = await ProductReview.query()
            .where({ userId: this.ctx.req.user!.id, reviewableType: morphType, reviewableId: id })
            .first()
        if (!review) throw new RequestException('Review not found', 404)

        await ProductReview.transaction(async () => {
            await review.delete()
            await this.recomputeAggregates(model, morphType, id)
        })

        return this.ctx.res.status(204).send()
    }

    /**
     * Resolve the product the route targets, 404ing on unknown type or id.
     */
    private async resolveReviewable () {
        const entry = REVIEWABLES[String(this.params.type)]
        if (!entry) throw new RequestException('Unknown product type', 404)

        const id = String(this.params.id)
        const target = await entry.model.query().find(id)
        if (!target) throw new RequestException('Product not found', 404)

        return { model: entry.model, morphType: entry.morphType, id }
    }

    /**
     * Recompute the product's server-owned rating and review-count from its
     * reviews. Single product scope, so a bounded read.
     */
    private async recomputeAggregates (model: Reviewable, morphType: string, id: string) {
        const ratings = (await ProductReview.query()
            .where({ reviewableType: morphType, reviewableId: id })
            .pluck('rating')).all() as number[]

        const reviewCount = ratings.length
        const rating = reviewCount
            ? Math.round((ratings.reduce((total, value) => total + Number(value), 0) / reviewCount) * 10) / 10
            : 0

        // Targeted update: avoid loading the model (the Likeable global scope
        // would add computed columns that a save() then tries to persist).
        await model.withoutGlobalScopes(async () => {
            await model.query().where({ id } as never).update({ rating, reviewCount } as never)
        })
    }
}

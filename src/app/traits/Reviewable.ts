import { Model } from '@arkstack/database'
import { trait } from '@arkstack/common/utils'

/**
 * Reviewable
 *
 * Exposes server-owned `rating` (average) and `reviewCount` as computed columns
 * derived from `product_reviews` at query time — they are never stored on the
 * model, so they can't drift. The morph type is the model's class name (e.g.
 * "Design"), matching how ProductReview stores `reviewable_type`.
 *
 * No top-level ProductReview import (raw subqueries), so the trait never forms
 * an import cycle with the models that use it.
 */
export const Reviewable = trait((Base: typeof Model) => class Reviewable extends Base {
    protected static override boot (): void {
        const morphType = this.name
        const table = this.getTable()
        const where = `where "reviewable_type" = '${morphType}' and "reviewable_id" = "${table}"."id"`

        this.addGlobalScope('review-stats', (query) => {
            // Cast to float8/int so the pg driver returns numbers, not numeric strings.
            query.addSelect(`(select coalesce(round(avg("rating")::numeric, 1), 0)::float8 from "product_reviews" ${where}) as "rating"`)
            query.addSelect(`(select count(*)::int from "product_reviews" ${where}) as "reviewCount"`)
        })
    }
})

import { Model } from '@arkstack/database'
import { MorphManyRelation } from 'arkormx/relationship'
import { getRegisteredModels } from 'arkormx'
import { stripComputedAttributes } from 'src/app/support/computed-attributes'
import { trait } from '@arkstack/common/utils'
import type { ProductReview } from '../models/ProductReview'

const productReviewModel = (): typeof ProductReview | undefined =>
  getRegisteredModels().find((model) => model.name === 'ProductReview') as never

/**
 * Reviewable
 *
 * Exposes server-owned `rating` (average) and `reviewCount` as computed columns
 * derived from `product_reviews` at query time via arkormx aggregate scopes —
 * never stored, so they can't drift. The morph type is the model's class name
 * (e.g. "Design"), matching how ProductReview stores `reviewable_type`.
 *
 * ProductReview is resolved from the model registry (not a top-level import) so
 * the trait forms no import cycle with the models that use it.
 */
export const Reviewable = trait(
  (Base: typeof Model) =>
    class Reviewable extends Base {
      public reviews(): MorphManyRelation<this, ProductReview> {
        return this.morphMany(productReviewModel()!, 'reviewable', 'reviewableId', 'reviewableType')
      }

      protected static override boot(): void {
        this.addGlobalScope('review-stats', (query) => {
          // Skip until ProductReview is registered (e.g. early in seeding); the
          // aggregates are read-only, so nothing depends on them being present.
          if (!productReviewModel()) return

          query.withCount('reviews as reviewCount')
          query.withAvg('reviews as rating', 'rating')
        })

        // rating/reviewCount are query-computed, not columns — never persist them.
        this.saving((model: Model) => stripComputedAttributes(model, ['rating', 'reviewCount']))
      }
    },
)

import { ClientProfile } from 'src/app/models/ClientProfile'
import { Design } from 'src/app/models/Design'
import { MarketListing } from 'src/app/models/MarketListing'
import type { Model } from '@arkstack/database'
import { ProductReview } from 'src/app/models/ProductReview'
import { ProductReviewFactory } from '../factories/ProductReviewFactory'
import { Seeder } from '@arkstack/database'
import { faker } from './IttaDemoSeederSupport'

/**
 * Product reviews on designs and marketplace listings. Design/MarketListing
 * ratings are computed live from `product_reviews` (Reviewable trait), so without
 * these every design and product would show a blank rating. Reviews come from the
 * seeded clients; most items get a few so the discovery UX reads as active.
 * (Tailor/seller profile ratings are stored aggregates set by their factories.)
 */
const REVIEWS_PER_ITEM = [2, 6] as const
const REVIEWED_SHARE = 0.8

export class IttaDemoReviewSeeder extends Seeder {
    public async run (): Promise<void> {
        await ProductReview.transaction(async () => {
            const clientIds = (await ClientProfile.query().get()).all()
                .map(profile => String(profile.getAttribute('userId')))
            if (!clientIds.length) return

            await this.reviewEach('Design', (await Design.query().get()).all(), clientIds)
            await this.reviewEach('MarketListing', (await MarketListing.query().get()).all(), clientIds)
        })
    }

    private async reviewEach (type: string, items: Model[], clientIds: string[]): Promise<void> {
        for (const item of items) {
            // Leave a slice unrated — a real catalogue is never 100% reviewed.
            if (faker.number.float() > REVIEWED_SHARE) continue

            const reviewableId = String(item.getAttribute('id'))
            // Idempotent: skip an item that already has reviews.
            if (await ProductReview.query().where({ reviewableType: type, reviewableId }).first()) continue

            const count = faker.number.int({ min: REVIEWS_PER_ITEM[0], max: REVIEWS_PER_ITEM[1] })
            const reviewers = faker.helpers.arrayElements(clientIds, Math.min(clientIds.length, count))
            for (const userId of reviewers) {
                await ProductReview.factory<ProductReviewFactory>().create({
                    userId,
                    reviewableType: type,
                    reviewableId,
                } as never)
            }
        }
    }
}

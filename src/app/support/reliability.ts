import { reliabilityDelta, reliabilityFromDeltas } from './orders'

import { TailorProfile } from '@app/models/TailorProfile'
import { Job } from '@app/models/Job'
import { OrderExtension } from '@app/models/OrderExtension'
import { OrderReview } from '@app/models/OrderReview'

/**
 * Recompute and persist a tailor's reliability score from all their completed
 * orders. Each order contributes a delta based on delivery vs. its (live)
 * promised date and hard stop, with a penalty for serial approved extensions.
 */
export async function recomputeProviderReliability(tailorProfileId: string): Promise<number> {
  const orders = await Job.query().where({ providerId: tailorProfileId, status: 'completed' }).get()

  const deltas: number[] = []

  for (const order of orders.all()) {
    if (!order.deliveredDate || !order.promisedDate || !order.hardStopDate) continue

    const grantedExtensions = Number(
      await OrderExtension.query().where({ orderId: order.id, status: 'approved' }).count(),
    )

    deltas.push(
      reliabilityDelta(
        order.promisedDate,
        order.hardStopDate,
        order.deliveredDate,
        grantedExtensions,
      ),
    )
  }

  const score = reliabilityFromDeltas(deltas)
  const profile = await TailorProfile.query().find(tailorProfileId)

  if (profile) await profile.fill({ reliabilityScore: score }).save()

  return score
}

/**
 * Recompute and persist a tailor's rating (mean) and review count from their
 * order reviews.
 */
export async function recomputeProviderRating(
  tailorProfileId: string,
): Promise<{ rating: number; reviewCount: number }> {
  const reviews = await OrderReview.query()
    .where({ providerId: tailorProfileId })
    .whereRaw('taken_down_at IS NULL')
    .get()
  const ratings = reviews
    .all()
    .map((review) => Number(review.rating ?? 0))
    .filter((value) => value > 0)
  const reviewCount = ratings.length
  const rating = reviewCount
    ? Math.round((ratings.reduce((total, value) => total + value, 0) / reviewCount) * 10) / 10
    : 0

  const profile = await TailorProfile.query().find(tailorProfileId)

  if (profile) await profile.fill({ rating, reviewCount }).save()

  return { rating, reviewCount }
}

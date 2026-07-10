import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { Job } from '@app/models/Job'
import { OrderReview } from '@app/models/OrderReview'
import { RequestException } from '@arkstack/common'
import ReviewCollection from 'src/app/http/resources/ReviewCollection'
import ReviewResource from 'src/app/http/resources/ReviewResource'
import { User } from '@app/models/User'
import { awardGamification } from '@app/support/gamification/award'
import { attachedMediaUrls, syncMedia } from 'src/app/support/media'
import { notify, recordActivity } from 'src/app/support/events'
import { recomputeProviderRating } from 'src/app/support/reliability'

function initialsOf (name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('')
}

/**
 * ReviewController
 *
 * Order reviews: a client reviews a completed order once; the tailor may reply.
 * Publishing a review recomputes the tailor's rating aggregates and emits an
 * activity + notification.
 */
export default class ReviewController extends BaseController {
    /** Public: a tailor's reviews, newest first; filterable by rating/garment/replied. */
    async forTailor () {
        const tailorProfile = await TailorProfile.query().findOrFail(String(this.params.tailor))
        const replied = this.query.replied

        const reviews = await OrderReview.query()
            .where({ providerId: tailorProfile.id })
            .whereRaw('taken_down_at IS NULL')
            .when(this.query.rating, q => q.where({ rating: Number(this.query.rating) }))
            .when(this.query.garmentTag, q => q.where({ garmentTag: String(this.query.garmentTag) }))
            .when(replied === 'true', q => q.where({ providerReply: { not: null } }))
            .when(replied === 'false', q => q.where({ providerReply: null }))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .get()

        await this.hydratePhotos(reviews.all())

        return new ReviewCollection(reviews).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Client reviews a completed order (one per order). */
    async create () {
        const order = await Job.query().findOrFail(String(this.params.job))
        const clientProfile = await ClientProfile.query().where({ userId: this.ctx.req.user!.id }).first()
        if (!clientProfile || order.clientId !== clientProfile.id) {
            throw new RequestException('Only the client can review this order', 403)
        }
        if (order.status !== 'completed') throw new RequestException('You can review an order once it is completed', 422)

        const existing = await OrderReview.query().where({ orderId: order.id }).first()
        if (existing) throw new RequestException('This order has already been reviewed', 409)

        const data = await this.validate({
            rating: ['required', 'integer', 'min:1', 'max:5'],
            body: ['required', 'string', 'min:10'],
            garmentTag: ['nullable', 'string'],
            photos: ['nullable', 'array'],
        })

        const client = await User.query().find(this.ctx.req.user!.id)
        const name = String(client?.getAttribute('name') ?? '')

        const review = await new OrderReview().fill({
            orderId: order.id,
            providerId: order.providerId,
            clientName: name,
            clientInitials: initialsOf(name),
            rating: data.rating,
            body: data.body,
            garmentTag: data.garmentTag ?? null,
        }).save()

        // `photos` are uploaded-media ids; attach them to the review.
        await syncMedia({
            attachableType: 'OrderReview',
            attachableId: review.id,
            collection: 'photos',
            mediaIds: Array.isArray(data.photos) ? data.photos.map(String) : [],
            ownerId: this.ctx.req.user!.id,
        })

        await awardGamification(this.ctx.req.user!.id, { type: 'review-left', key: `review-left:${review.id}` })

        if (order.providerId) {
            await recomputeProviderRating(order.providerId)
            await this.emitReviewEvents(order, review)

            if (Number(data.rating) === 5) {
                const tailorProfile = await TailorProfile.query().find(order.providerId)
                if (tailorProfile?.userId) {
                    await awardGamification(tailorProfile.userId, { type: 'five-star-received', key: `five-star:${review.id}` })
                }
            }
        }

        await this.hydratePhotos([review])

        return new ReviewResource(review).additional({
            status: 'success', message: 'Review submitted', code: 201,
        }).response().setStatusCode(201)
    }

    /** Resolve each review's attached photo URLs onto a `photoUrls` attribute. */
    private async hydratePhotos (reviews: OrderReview[]): Promise<void> {
        for (const review of reviews) {
            review.setAttribute('photoUrls', await attachedMediaUrls('OrderReview', review.id, 'photos'))
        }
    }

    /** Tailor replies to a review of their order. */
    async reply () {
        const review = await OrderReview.query().findOrFail(String(this.params.orderReview))
        const tailorProfile = await this.activeTailorProfile()
        if (!tailorProfile || review.providerId !== tailorProfile.id) {
            throw new RequestException('Only the reviewed tailor can reply', 403)
        }

        const data = await this.validate({ reply: ['required', 'string'] })
        await review.fill({ providerReply: data.reply }).save()
        await this.notifyClientOfReply(review)
        await this.hydratePhotos([review])

        return new ReviewResource(review).additional({ status: 'success', message: 'Reply posted', code: 200 })
    }

    private async emitReviewEvents (order: Job, review: OrderReview): Promise<void> {
        const tailorProfile = await TailorProfile.query().find(String(order.providerId))

        await recordActivity({
            userId: this.ctx.req.user!.id,
            type: 'REVIEW_LEFT',
            title: 'Review left',
            description: `You reviewed ${order.title}`,
            icon: 'star',
            meta: { orderId: order.id, reviewId: review.id, side: 'client' },
            dedupeKey: `review-left:${review.id}`,
        })
        if (tailorProfile?.userId) {
            await notify({
                userId: tailorProfile.userId,
                recipientRole: 'tailor',
                type: 'REVIEW_RECEIVED',
                title: 'New review',
                description: `You received a ${review.rating}-star review.`,
                meta: { orderId: order.id, reviewId: review.id, side: 'provider' },
                dedupeKey: `review-received:${review.id}`,
            })
        }
    }

    private async notifyClientOfReply (review: OrderReview): Promise<void> {
        const order = await Job.query().find(review.orderId)
        const clientProfile = order?.clientId ? await ClientProfile.query().find(order.clientId) : null
        if (!clientProfile?.userId) return

        await notify({
            userId: clientProfile.userId,
            recipientRole: 'client',
            type: 'REVIEW_REPLY',
            title: 'Tailor replied to your review',
            description: 'A tailor replied to a review you left.',
            meta: { reviewId: review.id },
            dedupeKey: `review-reply:${review.id}`,
        })
    }
}

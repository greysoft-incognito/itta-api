import { Bid } from 'src/app/models/Bid'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Job } from 'src/app/models/Job'
import { MILESTONE_STAGES, stageIndex } from 'src/app/support/orders'
import { OrderMilestone } from 'src/app/models/OrderMilestone'
import { Seeder } from '@arkstack/database'
import { SewRequest } from 'src/app/models/SewRequest'
import { User } from 'src/app/models/User'
import { avatarSwatchFor } from 'src/app/support/sew-posts'
import { json } from './IttaDemoSeederSupport'

const posts = [
    ['wedding-guest', 'Lace wedding-guest dress with gold accents, navy base, soft silhouette.', ['Wedding', 'Lace', 'Lagos'], 90000, 21, 'Lagos', 'open'],
    ['corporate-suit', 'Two-piece corporate suit, clean silhouette and soft shoulder line.', ['Corporate', 'Abuja'], 130000, 28, 'Abuja', 'closed'],
    ['reception-gown', 'Reception gown alteration: adjust bodice fit and shorten hem.', ['Wedding', 'Alteration'], 60000, 14, 'Lagos', 'open'],
    ['kaftan-set', 'Matching kaftan set for two adults and one child.', ['Family Event', 'Ibadan'], 110000, 30, 'Ibadan', 'open'],
    ['casual-set', 'Relaxed weekend set, breathable and easy fit.', ['Casual', 'Port Harcourt'], 75000, 18, 'Port Harcourt', 'closed'],
] as const

const bids = [
    ['wedding-guest', 'esther@example.com', 85000, 14, 'Can deliver with two fittings included.', false],
    ['wedding-guest', 'kelechi@example.com', 78000, 18, 'Includes fabric sourcing from market.', true],
    ['corporate-suit', 'ify@example.com', 118000, 24, 'Structured workwear finish with fittings.', false],
    ['casual-set', 'kelechi@example.com', 68000, 14, 'Clean casual finish with market fabric pickup.', false],
    ['reception-gown', 'zainab@example.com', 55000, 24, 'Bridal lace adjustments with one fitting.', false],
    ['corporate-suit', 'esther@example.com', 125000, 17, 'Office capsule set with premium finishing.', false],
    ['casual-set', 'ify@example.com', 72000, 15, 'Modern co-ord with relaxed streetwear cut.', false],
    ['kaftan-set', 'zainab@example.com', 105000, 18, 'Family set with coordinated traditional details.', false],
] as const

const jobs = [
    ['Custom Ankara Dress', 'active', '2026-01-10', '2026-02-05', '2026-02-10', 65, 'esther@example.com', 20, 65000, 0],
    ['Reception Lace Gown', 'active', '2026-01-14', '2026-02-08', '2026-02-12', 82, 'zainab@example.com', 18, 55000, 1],
    ['Corporate Two-Piece Set', 'active', '2026-01-20', '2026-02-16', '2026-02-19', 48, 'ify@example.com', 24, 118000, 2],
    ['Weekend Kaftan Alteration', 'active', '2026-01-28', '2026-02-18', '2026-02-22', 15, 'kelechi@example.com', 14, 68000, 3],
    ['Bridal Reception Gown', 'completed', '2025-11-03', '2025-11-27', '2025-11-30', 100, 'zainab@example.com', 24, 90000, 4],
    ['Office Capsule Set', 'completed', '2025-12-01', '2025-12-18', '2025-12-21', 100, 'esther@example.com', 17, 125000, 5],
    ['Streetwear Co-ord', 'completed', '2025-12-05', '2025-12-20', '2025-12-23', 100, 'ify@example.com', 15, 72000, 6],
    ['Traditional Family Set', 'completed', '2025-12-10', '2025-12-28', '2025-12-31', 100, 'zainab@example.com', 18, 105000, 7],
] as const

export class IttaDemoWorkSeeder extends Seeder {
    public async run (): Promise<void> {
        await SewRequest.transaction(async () => {
            const amina = await User.query().where({ email: 'amina@example.com' }).firstOrFail()
            const aminaProfile = await ClientProfile.query().where({ userId: amina.id }).firstOrFail()

            const postBySlug = new Map<string, SewRequest>()
            for (const [slug, body, tags, budgetAmount, deliveryDays, location, status] of posts) {
                const attributes = {
                    userId: amina.id, body, tags: json(tags), budgetKind: 'open', budgetAmount,
                    desiredDeliveryDays: deliveryDays, location, status,
                }
                const existing = await SewRequest.query().where({ userId: amina.id, body }).first()
                postBySlug.set(slug, existing
                    ? await existing.fill(attributes).save()
                    : await new SewRequest().fill(attributes).save())
            }

            const bidBySlugCreator = new Map<string, Bid>()
            for (const [slug, email, amount, estimatedDays, message, viewed] of bids) {
                const post = postBySlug.get(slug)!
                const creator = await User.query().where({ email }).firstOrFail()
                const profile = await CreatorProfile.query().where({ userId: creator.id }).firstOrFail()
                const attributes = {
                    postId: post.id, creatorId: profile.id, creatorName: String(creator.getAttribute('name') ?? ''),
                    creatorRating: Number(profile.rating ?? 0), creatorProSubscriber: false,
                    creatorAvatarSwatch: avatarSwatchFor(profile.id),
                    portfolioSampleSwatches: json([avatarSwatchFor(profile.id)]),
                    amount, estimatedDays, message, viewedByClient: viewed, status: 'pending',
                }
                const existing = await Bid.query().where({ postId: post.id, creatorId: profile.id }).first()
                bidBySlugCreator.set(`${slug}:${profile.id}`, existing
                    ? await existing.fill(attributes).save()
                    : await new Bid().fill(attributes).save())
            }

            const seededBids = [...bidBySlugCreator.values()]
            for (const [title, status, startDate, dueDate, hardStopDate, progress, email, durationDays, price, bidIndex] of jobs) {
                const creator = await User.query().where({ email }).firstOrFail()
                const profile = await CreatorProfile.query().where({ userId: creator.id }).firstOrFail()
                const selectedBid = seededBids[bidIndex]!
                const completed = status === 'completed'
                const currentStage = completed ? 'review-rating' : 'sewing-in-progress'
                const attributes = {
                    title, status, price, postId: selectedBid.postId, startDate, dueDate, hardStopDate, progress,
                    currentStage, promisedDate: dueDate, originalPromisedDate: dueDate, etaDays: durationDays,
                    deliveredDate: completed ? dueDate : null,
                    clientName: String(amina.getAttribute('name') ?? ''), creatorName: String(creator.getAttribute('name') ?? ''), durationDays,
                    selectedBidId: selectedBid.id, clientId: aminaProfile.id, creatorId: profile.id,
                    progressUpdates: json(completed ? [{ preset: 'Delivered and completed', createdAt: dueDate }] : []),
                }
                const existing = await Job.query().where({ selectedBidId: selectedBid.id }).first()
                const order = existing ? await existing.fill(attributes).save() : await new Job().fill(attributes).save()
                await this.seedMilestones(order.id, stageIndex(currentStage), startDate, dueDate)
            }
        })
    }

    /** Create the ordered milestone set, marking those up to `reachedThrough` reached. */
    private async seedMilestones (orderId: string, reachedThrough: number, startDate: string, dueDate: string): Promise<void> {
        if (await OrderMilestone.query().where({ orderId }).first()) return

        let position = 0
        for (const { stage, label } of MILESTONE_STAGES) {
            const reached = position <= reachedThrough
            await new OrderMilestone().fill({
                orderId, stage, label, position,
                reachedAt: reached ? (stage === 'delivered' || stage === 'review-rating' ? dueDate : startDate) : null,
                photos: [],
            }).save()
            position++
        }
    }
}

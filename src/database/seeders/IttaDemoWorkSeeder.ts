import { Bid } from 'src/app/models/Bid'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { Job } from 'src/app/models/Job'
import { JobFactory } from '../factories/JobFactory'
import { MILESTONE_STAGES, stageIndex } from 'src/app/support/orders'
import { OrderMilestone } from 'src/app/models/OrderMilestone'
import { Seeder } from '@arkstack/database'
import { SewRequest } from 'src/app/models/SewRequest'
import type { User } from 'src/app/models/User'
import { avatarSwatchFor } from 'src/app/support/sew-posts'
import { faker, json } from './IttaDemoSeederSupport'

// How many clients post, and how many public posts each one makes.
const POSTER_COUNT = 6
const POSTS_PER_CLIENT = [1, 3] as const

/**
 * Public sew posts, bids, and the orders that come from accepting them — between
 * the faker population (queried by role). All content is faker-generated; only
 * the relationships (post owner, bidder, accepted bid → order) are wired here.
 * Posts carry real reference imagery so they surface in the visuals-only rails.
 */
export class IttaDemoWorkSeeder extends Seeder {
    public async run (): Promise<void> {
        await SewRequest.transaction(async () => {
            const clients = (await ClientProfile.query().with('user').get()).all()
            const tailors = (await TailorProfile.query().with('user').get()).all()
            if (!clients.length || !tailors.length) return

            for (const clientProfile of clients.slice(0, POSTER_COUNT)) {
                const client = clientProfile.getAttribute('user') as User
                // Idempotent: skip a client who already has posts.
                if (await SewRequest.query().where({ userId: client.id }).first()) continue

                const postCount = faker.number.int({ min: POSTS_PER_CLIENT[0], max: POSTS_PER_CLIENT[1] })
                for (let p = 0; p < postCount; p++) {
                    await this.seedPost(client, clientProfile, tailors)
                }
            }
        })
    }

    private async seedPost (client: User, clientProfile: ClientProfile, tailors: TailorProfile[]): Promise<void> {
        const post = await new SewRequest().fill({
            userId: client.id,
            body: faker.commerce.productDescription(),
            tags: json([faker.commerce.department(), faker.location.city()]),
            // Reference imagery so the post reads as visual (hasVisuals rails).
            images: json(Array.from(
                { length: faker.number.int({ min: 1, max: 3 }) },
                (_v, i) => faker.image.africanFashion({ seed: `${client.id}-${i}` }),
            )),
            budgetKind: 'open',
            budgetAmount: faker.number.int({ min: 50000, max: 150000 }),
            desiredDeliveryDays: faker.number.int({ min: 14, max: 30 }),
            location: faker.location.city(),
            status: 'open',
        }).save()
        await post.makeFashionId()

        // A handful of tailors bid on the post.
        const bidders = faker.helpers.arrayElements(tailors, Math.min(tailors.length, faker.number.int({ min: 1, max: 3 })))
        const bids: Bid[] = []
        for (const tailorProfile of bidders) {
            const tailor = tailorProfile.getAttribute('user') as User
            const bid = await new Bid().fill({
                postId: post.id,
                providerId: tailorProfile.id,
                providerName: String(tailor.getAttribute('name') ?? ''),
                providerRating: Number(tailorProfile.getAttribute('rating') ?? 0),
                providerProSubscriber: false,
                providerAvatarSwatch: avatarSwatchFor(tailorProfile.id),
                portfolioSampleSwatches: json([avatarSwatchFor(tailorProfile.id)]),
                amount: faker.number.int({ min: 40000, max: 140000 }),
                estimatedDays: faker.number.int({ min: 10, max: 28 }),
                message: faker.lorem.sentence(),
                viewedByClient: faker.datatype.boolean(),
                status: 'pending',
            }).save()
            bids.push(bid)
        }

        // Accept the first bid on ~half the posts → create an order.
        if (bids.length && faker.datatype.boolean()) {
            await this.createOrder(post, bids[0], clientProfile, bidders[0], client)
        }
    }

    private async createOrder (
        post: SewRequest,
        bid: Bid,
        clientProfile: ClientProfile,
        tailorProfile: TailorProfile,
        client: User,
    ): Promise<void> {
        const tailor = tailorProfile.getAttribute('user') as User

        // The factory generates the whole order state (status, dates, stage,
        // progress, delivery). We only wire the relationships + party names.
        const order = await Job.factory<JobFactory>().create({
            postId: post.id,
            selectedBidId: bid.id,
            clientId: clientProfile.id,
            providerId: tailorProfile.id,
            clientName: String(client.getAttribute('name') ?? ''),
            providerName: String(tailor.getAttribute('name') ?? ''),
        } as never)

        await bid.fill({ status: 'accepted' }).save()
        await this.seedMilestones(
            order.id,
            stageIndex(String(order.getAttribute('currentStage'))),
            String(order.getAttribute('startDate')),
            String(order.getAttribute('dueDate')),
        )
    }

    /** Create the ordered milestone set, marking those up to `reachedThrough` reached. */
    private async seedMilestones (orderId: string, reachedThrough: number, startDate: string, dueDate: string): Promise<void> {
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

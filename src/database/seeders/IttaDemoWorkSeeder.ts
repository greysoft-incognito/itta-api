import { Bid } from 'src/app/models/Bid'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Job } from 'src/app/models/Job'
import { JobFactory } from '../factories/JobFactory'
import { MILESTONE_STAGES, stageIndex } from 'src/app/support/orders'
import { OrderMilestone } from 'src/app/models/OrderMilestone'
import { Seeder } from '@arkstack/database'
import { SewRequest } from 'src/app/models/SewRequest'
import type { User } from 'src/app/models/User'
import { avatarSwatchFor } from 'src/app/support/sew-posts'
import { fakerEN_NG as faker } from '@faker-js/faker'
import { json } from './IttaDemoSeederSupport'

const POST_COUNT = 5

function isoDate (offsetDays: number): string {
    return new Date(Date.now() + offsetDays * 86_400_000).toISOString().slice(0, 10)
}

/**
 * Public sew posts, bids, and the orders that come from accepting them — between
 * the faker population (queried by role). All content is faker-generated; only
 * the relationships (post owner, bidder, accepted bid → order) are wired here.
 */
export class IttaDemoWorkSeeder extends Seeder {
    public async run (): Promise<void> {
        await SewRequest.transaction(async () => {
            const clients = (await ClientProfile.query().with('user').get()).all()
            const creators = (await CreatorProfile.query().with('user').get()).all()
            if (!clients.length || !creators.length) return

            // One client plays the demo "poster" with public posts + resulting orders.
            const clientProfile = clients[0]
            const client = clientProfile.getAttribute('user') as User
            if (await SewRequest.query().where({ userId: client.id }).first()) return

            for (let p = 0; p < POST_COUNT; p++) {
                const post = await new SewRequest().fill({
                    userId: client.id,
                    body: faker.commerce.productDescription(),
                    tags: json([faker.commerce.department(), faker.location.city()]),
                    budgetKind: 'open',
                    budgetAmount: faker.number.int({ min: 50000, max: 150000 }),
                    desiredDeliveryDays: faker.number.int({ min: 14, max: 30 }),
                    location: faker.location.city(),
                    status: 'open',
                }).save()
                await post.makeFashionId()

                // A handful of creators bid on the post.
                const bidders = faker.helpers.arrayElements(creators, Math.min(creators.length, faker.number.int({ min: 1, max: 3 })))
                const bids: Bid[] = []
                for (const creatorProfile of bidders) {
                    const creator = creatorProfile.getAttribute('user') as User
                    const bid = await new Bid().fill({
                        postId: post.id,
                        creatorId: creatorProfile.id,
                        creatorName: String(creator.getAttribute('name') ?? ''),
                        creatorRating: Number(creatorProfile.getAttribute('rating') ?? 0),
                        creatorProSubscriber: false,
                        creatorAvatarSwatch: avatarSwatchFor(creatorProfile.id),
                        portfolioSampleSwatches: json([avatarSwatchFor(creatorProfile.id)]),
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
        })
    }

    private async createOrder (
        post: SewRequest,
        bid: Bid,
        clientProfile: ClientProfile,
        creatorProfile: CreatorProfile,
        client: User,
    ): Promise<void> {
        const creator = creatorProfile.getAttribute('user') as User
        const completed = faker.datatype.boolean()
        const durationDays = Number(bid.getAttribute('estimatedDays') ?? 14)
        const startDate = isoDate(-faker.number.int({ min: 10, max: 40 }))
        const dueDate = isoDate(completed ? -faker.number.int({ min: 1, max: 5 }) : faker.number.int({ min: 5, max: 20 }))
        const currentStage = completed ? 'review-rating' : 'sewing-in-progress'

        const order = await Job.factory<JobFactory>().create({
            status: completed ? 'completed' : 'active',
            price: Number(bid.getAttribute('amount') ?? 0),
            postId: post.id,
            startDate,
            dueDate,
            hardStopDate: dueDate,
            progress: completed ? 100 : faker.number.int({ min: 20, max: 80 }),
            currentStage,
            promisedDate: dueDate,
            originalPromisedDate: dueDate,
            etaDays: durationDays,
            deliveredDate: completed ? dueDate : null,
            clientName: String(client.getAttribute('name') ?? ''),
            creatorName: String(creator.getAttribute('name') ?? ''),
            durationDays,
            selectedBidId: bid.id,
            clientId: clientProfile.id,
            creatorId: creatorProfile.id,
            progressUpdates: json(completed ? [{ preset: 'Delivered and completed', createdAt: dueDate }] : []),
        } as never)

        await bid.fill({ status: 'accepted' }).save()
        await this.seedMilestones(order.id, stageIndex(currentStage), startDate, dueDate)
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

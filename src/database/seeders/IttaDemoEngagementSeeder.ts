import { Activity } from 'src/app/models/Activity'
import { ActivityFactory } from '../factories/ActivityFactory'
import { Bid } from 'src/app/models/Bid'
import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Job } from 'src/app/models/Job'
import { Measurement } from 'src/app/models/Measurement'
import { MeasurementFactory } from '../factories/MeasurementFactory'
import { Seeder } from '@arkstack/database'
import { SewRequest } from 'src/app/models/SewRequest'
import type { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import { UserNotificationFactory } from '../factories/UserNotificationFactory'
import { json } from './IttaDemoSeederSupport'

/**
 * Measurement profiles for clients, plus notifications/activities tied to the
 * population's real posts/bids/orders (queried, not referenced by title/email).
 */
export class IttaDemoEngagementSeeder extends Seeder {
    public async run (): Promise<void> {
        await Activity.transaction(async () => {
            const clients = (await ClientProfile.query().with('user').get()).all()
            const creators = (await CreatorProfile.query().with('user').get()).all()
            if (!clients.length) return

            // A default measurement profile per client.
            for (const profile of clients) {
                const user = profile.getAttribute('user') as User
                if (await Measurement.query().where({ userId: user.id }).first()) continue
                await Measurement.factory<MeasurementFactory>().create({ userId: user.id } as never)
            }

            // Flavour events for the demo poster, tied to their actual work.
            const demoProfile = clients[0]
            const demo = demoProfile.getAttribute('user') as User
            if (await Activity.query().where({ userId: demo.id }).first()) return

            const request = await SewRequest.query().where({ userId: demo.id }).first()
            const order = await Job.query().where({ clientId: demoProfile.id }).first()
            const bid = request ? await Bid.query().where({ postId: request.getAttribute('id') }).first() : null

            const events: Array<Promise<unknown>> = []

            if (request) {
                events.push(this.activity({
                    userId: demo.id, type: 'REQUEST_CREATED', title: 'Request created',
                    description: String(request.getAttribute('body') ?? ''), icon: 'assignment',
                    meta: json({ requestId: request.getAttribute('id') }),
                }))
            }

            if (bid) {
                const bidderProfileId = bid.getAttribute('creatorId')
                const bidder = creators.find(c => c.id === bidderProfileId)?.getAttribute('user') as User | undefined
                if (bidder) {
                    events.push(this.notification({
                        userId: bidder.id, type: 'BID_VIEWED', title: 'Bid viewed',
                        description: 'Your bid was viewed by the client.',
                        meta: json({ bidId: bid.getAttribute('id') }),
                    }))
                }
                events.push(this.activity({
                    userId: demo.id, type: 'BID_RECEIVED', title: 'New bid received',
                    description: `${bid.getAttribute('creatorName')} placed a bid`, icon: 'local_offer',
                    meta: json({ bidId: bid.getAttribute('id') }),
                }))
            }

            if (order) {
                events.push(this.notification({
                    userId: demo.id, type: 'JOB_UPDATE', title: 'Progress update',
                    description: `Update on ${order.getAttribute('title')}`,
                    meta: json({ jobId: order.getAttribute('id') }),
                }))
                events.push(this.activity({
                    userId: demo.id, type: 'JOB_PROGRESS_UPDATED', title: 'Progress update',
                    description: `Progress on ${order.getAttribute('title')}`, icon: 'timeline',
                    meta: json({ jobId: order.getAttribute('id') }),
                }))
            }

            await Promise.all(events)
        })
    }

    private async notification (attributes: Record<string, unknown>): Promise<unknown> {
        return await UserNotification.factory<UserNotificationFactory>().create(attributes as never)
    }

    private async activity (attributes: Record<string, unknown>): Promise<unknown> {
        return await Activity.factory<ActivityFactory>().create(attributes as never)
    }
}

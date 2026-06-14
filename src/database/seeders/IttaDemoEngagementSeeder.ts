import { Activity } from 'src/app/models/Activity'
import { ActivityFactory } from '../factories/ActivityFactory'
import { Bid } from 'src/app/models/Bid'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Seeder } from '@arkstack/database'
import { Job } from 'src/app/models/Job'
import { Measurement } from 'src/app/models/Measurement'
import { MeasurementFactory } from '../factories/MeasurementFactory'
import { SewRequest } from 'src/app/models/SewRequest'
import { User } from 'src/app/models/User'
import { UserNotification } from 'src/app/models/UserNotification'
import { UserNotificationFactory } from '../factories/UserNotificationFactory'
import { json, persist } from './IttaDemoSeederSupport'

export class IttaDemoEngagementSeeder extends Seeder {
    public async run (): Promise<void> {
        await Activity.transaction(async () => {
            const amina = await User.query().where({ email: 'amina@example.com' }).firstOrFail()
            const esther = await User.query().where({ email: 'esther@example.com' }).firstOrFail()
            const estherProfile = await CreatorProfile.query()
                .where({ userId: esther.id })
                .firstOrFail()
            const request = await SewRequest.query()
                .where({ userId: amina.id })
                .whereRaw('"body" ILIKE ?', ['%wedding-guest%'])
                .firstOrFail()
            const bid = await Bid.query()
                .where({ postId: request.id, creatorId: estherProfile.id })
                .firstOrFail()
            const job = await Job.query().where({ title: 'Custom Ankara Dress' }).firstOrFail()

            await this.measurement({
                userId: amina.id,
                label: 'Current',
                isDefault: true,
                unitPreference: 'cm',
                code: 'ITT-7F2A',
                values: json({
                    shoulder: 43,
                    bust: 92,
                    waist: 74,
                    hip: 98,
                    sleeve: 60,
                    inseam: 78,
                }),
            })

            await Promise.all([
                this.notification({
                    userId: esther.id,
                    type: 'BID_VIEWED',
                    title: 'Bid viewed',
                    description: 'Your bid on Wedding Guest Dress was viewed.',
                    meta: json({ bidId: bid.id, requestId: request.id }),
                }),
                this.notification({
                    userId: amina.id,
                    type: 'JOB_UPDATE',
                    title: 'Progress update',
                    description: 'Fabric has been sourced for Custom Ankara Dress.',
                    meta: json({ jobId: job.id }),
                }),
                this.activity({
                    userId: amina.id,
                    type: 'REQUEST_CREATED',
                    title: 'Request created',
                    description: request.title,
                    icon: 'assignment',
                    meta: json({ requestId: request.id }),
                }),
                this.activity({
                    userId: amina.id,
                    type: 'BID_RECEIVED',
                    title: 'New bid received',
                    description: `${esther.name} placed a bid`,
                    icon: 'local_offer',
                    meta: json({ bidId: bid.id, requestId: request.id }),
                }),
                this.activity({
                    userId: amina.id,
                    type: 'JOB_PROGRESS_UPDATED',
                    title: 'Progress update',
                    description: `Fabric sourced for ${job.title}`,
                    icon: 'timeline',
                    meta: json({ jobId: job.id }),
                }),
            ])
        })
    }

    private async measurement (attributes: Record<string, any>) {
        const existing = await Measurement.query().where({ code: attributes.code }).first()

        return await persist(existing, attributes, async () => {
            return await Measurement.factory<MeasurementFactory>().create(attributes)
        })
    }

    private async notification (attributes: Record<string, any>) {
        const existing = await UserNotification.query()
            .where({ userId: attributes.userId, type: attributes.type, title: attributes.title })
            .first()

        return await persist(existing, attributes, async () => {
            return await UserNotification.factory<UserNotificationFactory>().create(attributes)
        })
    }

    private async activity (attributes: Record<string, any>) {
        const existing = await Activity.query()
            .where({ userId: attributes.userId, type: attributes.type, title: attributes.title })
            .first()

        return await persist(existing, attributes, async () => {
            return await Activity.factory<ActivityFactory>().create(attributes)
        })
    }
}

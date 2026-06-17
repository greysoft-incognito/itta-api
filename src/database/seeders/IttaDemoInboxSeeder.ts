import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Measurement } from 'src/app/models/Measurement'
import { MeasurementFactory } from '../factories/MeasurementFactory'
import { Seeder } from '@arkstack/database'
import type { User } from 'src/app/models/User'
import { completenessOf } from 'src/app/support/measurement-zones'
import { fakerEN_NG as faker } from '@faker-js/faker'

const FABRIC_HANDLING = ['creator-sources', 'own-fabric', 'market-purchase'] as const
const REQUEST_STATUS = ['pending', 'pending', 'accepted'] as const

/**
 * Direct sew requests into a creator's inbox, each from a faker client with a
 * measurement snapshot. Population is queried by role — no hard-coded clients.
 */
export class IttaDemoInboxSeeder extends Seeder {
    public async run (): Promise<void> {
        const clients = (await ClientProfile.query().with('user').get()).all()
        const creators = (await CreatorProfile.query().with('user').get()).all()
        if (!clients.length || !creators.length) return

        const creator = creators[0].getAttribute('user') as User
        if (await DirectSewRequest.query().where({ creatorId: creator.id }).first()) return

        const requesters = faker.helpers.arrayElements(clients, Math.min(clients.length, 4))
        for (const profile of requesters) {
            const client = profile.getAttribute('user') as User
            const measurement = (await Measurement.query().where({ userId: client.id }).first())
                ?? await Measurement.factory<MeasurementFactory>().create({ userId: client.id } as never)

            const values = (measurement.getAttribute('values') ?? {}) as Record<string, number>
            const status = faker.helpers.arrayElement(REQUEST_STATUS)

            const request = await new DirectSewRequest().fill({
                clientId: client.id,
                creatorId: creator.id,
                designReference: { kind: 'description', description: faker.commerce.productDescription() },
                measurementProfileId: measurement.getAttribute('id'),
                snapshotLabel: measurement.getAttribute('label'),
                snapshotValues: values,
                snapshotCompleteness: completenessOf(values),
                fabricHandling: faker.helpers.arrayElement(FABRIC_HANDLING),
                budgetKind: 'fixed',
                budgetAmount: faker.number.int({ min: 30000, max: 90000 }),
                desiredDeliveryDate: new Date(Date.now() + faker.number.int({ min: 14, max: 42 }) * 86_400_000)
                    .toISOString().slice(0, 10),
                notes: faker.helpers.maybe(() => faker.lorem.sentence()) ?? null,
                status,
                creatorRepliedAt: status === 'accepted' || faker.datatype.boolean() ? new Date() : null,
            }).save()

            await request.makeFashionId()
        }
    }
}

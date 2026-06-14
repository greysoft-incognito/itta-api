import { DirectSewRequest } from 'src/app/models/DirectSewRequest'
import { Hash } from '@arkstack/common'
import { Measurement } from 'src/app/models/Measurement'
import { Seeder } from '@arkstack/database'
import { User } from 'src/app/models/User'
import { completenessOf } from 'src/app/support/measurement-zones'

const FULL = { shoulder: 43, bust: 92, waist: 74, hip: 98, sleeve: 60, inseam: 78 } // 6/6
const PARTIAL = { shoulder: 41, bust: 88, waist: 70, hip: 95, sleeve: 58 } // 5/6

interface RequestSeed {
    firstName: string
    lastName: string
    email: string
    label: string
    values: Record<string, number>
    designSummary: string
    fabricHandling: string
    budgetKind: 'fixed' | 'open'
    budgetAmount: number | null
    deliveryDays: number
    notes?: string
    status: 'pending' | 'accepted'
    replied?: boolean
}

const SEEDS: RequestSeed[] = [
    {
        firstName: 'Olamide', lastName: 'Adigun', email: 'olamide@example.com',
        label: 'Current', values: FULL,
        designSummary: 'Royal agbada, burgundy, gold embroidery, white shirt underneath',
        fabricHandling: 'creator-sources', budgetKind: 'fixed', budgetAmount: 65000, deliveryDays: 28,
        notes: 'For my brother\'s traditional wedding. Photos in attached design references.',
        status: 'pending',
    },
    {
        firstName: 'Tope', lastName: 'Akinwale', email: 'tope@example.com',
        label: 'Default', values: PARTIAL,
        designSummary: 'Casual agbada, beige linen, minimal embroidery',
        fabricHandling: 'own-fabric', budgetKind: 'fixed', budgetAmount: 32000, deliveryDays: 14,
        notes: 'Have linen already. Open to design suggestions on collar.',
        status: 'pending',
    },
    {
        firstName: 'Bukola', lastName: 'Ojo', email: 'bukola@example.com',
        label: 'Current', values: FULL,
        designSummary: 'Aso-oke iro & buba for engagement',
        fabricHandling: 'creator-sources', budgetKind: 'fixed', budgetAmount: 55000, deliveryDays: 21,
        status: 'pending', replied: true,
    },
    {
        firstName: 'Femi', lastName: 'Owolabi', email: 'femi@example.com',
        label: 'Current', values: FULL,
        designSummary: 'White agbada, wedding day',
        fabricHandling: 'market-purchase', budgetKind: 'fixed', budgetAmount: 70000, deliveryDays: 42,
        notes: 'Big event. Will need 2 fittings.',
        status: 'accepted',
    },
]

/**
 * Seeds a handful of direct sew requests into Esther's creator inbox, each from
 * its own demo client with a measurement snapshot, covering the new / replied /
 * accepted states. Idempotent by (client, creator).
 */
export class IttaDemoInboxSeeder extends Seeder {
    public async run (): Promise<void> {
        const esther = await User.query().where({ email: 'esther@example.com' }).firstOrFail()

        for (const seed of SEEDS) {
            const client = await this.client(seed)
            const profile = await this.profile(client.id, seed)
            await this.request(client, esther, profile, seed)
        }
    }

    private async client (seed: RequestSeed): Promise<User> {
        const existing = await User.query().where({ email: seed.email }).first()
        if (existing) return existing

        return new User().fill({
            firstName: seed.firstName,
            lastName: seed.lastName,
            email: seed.email,
            password: await Hash.make('password123'),
            role: 'client',
        }).save()
    }

    private async profile (clientId: string, seed: RequestSeed): Promise<Measurement> {
        const existing = await Measurement.query().where({ userId: clientId, label: seed.label }).first()
        if (existing) return existing

        return new Measurement().fill({
            userId: clientId, label: seed.label, isDefault: true, unitPreference: 'cm', values: seed.values,
        }).save()
    }

    private async request (client: User, creator: User, profile: Measurement, seed: RequestSeed): Promise<void> {
        const existing = await DirectSewRequest.query()
            .where({ clientId: client.id, creatorId: creator.id })
            .first()
        if (existing) return

        const desiredDeliveryDate = new Date(Date.now() + seed.deliveryDays * 24 * 60 * 60 * 1000)
            .toISOString().slice(0, 10)

        const request = await new DirectSewRequest().fill({
            clientId: client.id,
            creatorId: creator.id,
            designReference: { kind: 'description', description: seed.designSummary },
            measurementProfileId: profile.id,
            snapshotLabel: profile.label,
            snapshotValues: seed.values,
            snapshotCompleteness: completenessOf(seed.values),
            fabricHandling: seed.fabricHandling,
            budgetKind: seed.budgetKind,
            budgetAmount: seed.budgetAmount,
            desiredDeliveryDate,
            notes: seed.notes ?? null,
            status: seed.status,
            creatorRepliedAt: seed.replied ? new Date() : null,
        }).save()

        await request.makeFashionId()
    }
}

import { json, persist } from './IttaDemoSeederSupport'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { Entitlement } from 'src/app/models/Entitlement'
import { EntitlementFactory } from '../factories/EntitlementFactory'
import { Seeder } from '@arkstack/database'
import { User } from 'src/app/models/User'
import { UserFactory } from '../factories/UserFactory'

const creators = [
    {
        firstName: 'Esther',
        lastName: 'Adebayo',
        email: 'esther@example.com',
        location: 'Lagos, Nigeria',
        startingPrice: 15000,
        verified: true,
        specialisms: ['Ankara', 'Bridal'],
        bio: 'Custom tailoring and ready-made outfits.',
    },
    {
        firstName: 'Zainab',
        lastName: 'Yusuf',
        email: 'zainab@example.com',
        location: 'Lagos, Nigeria',
        startingPrice: 18000,
        verified: true,
        specialisms: ['Bridal', 'Lace'],
        bio: 'Bridal couture and premium lace.',
    },
    {
        firstName: 'Kelechi',
        lastName: 'Anozie',
        email: 'kelechi@example.com',
        location: 'Ibadan, Nigeria',
        startingPrice: 12000,
        verified: true,
        specialisms: ['Casual', 'Corporate'],
        bio: 'Everyday tailoring with clean finish.',
    },
    {
        firstName: 'Adekunle',
        lastName: 'Bello',
        email: 'adekunle@example.com',
        location: 'Abuja, Nigeria',
        startingPrice: 10000,
        verified: false,
        specialisms: ['Traditional'],
        bio: 'Classic traditional outfits.',
    },
    {
        firstName: 'Ify',
        lastName: 'Okoro',
        email: 'ify@example.com',
        location: 'Port Harcourt, Nigeria',
        startingPrice: 14000,
        verified: true,
        specialisms: ['Street', 'Ready-to-wear'],
        bio: 'Modern streetwear tailoring.',
    },
] as const

export class IttaDemoIdentitySeeder extends Seeder {
    public async run (): Promise<void> {
        await User.transaction(async () => {
            const amina = await this.user({
                firstName: 'Amina',
                lastName: 'Okoye',
                email: 'amina@example.com',
                phone: null,
                role: 'client',
            })
            await amina.makeFashionId()
            await this.clientProfile({
                userId: amina.id,
                location: 'Lagos, Nigeria',
                gender: 'female',
                onboardingCompletedAt: new Date('2025-09-01T00:00:00.000Z'),
            })

            for (const seed of creators) {
                const user = await this.user({
                    firstName: seed.firstName,
                    lastName: seed.lastName,
                    email: seed.email,
                    phone: null,
                    role: 'creator',
                })
                await user.makeFashionId()
                await this.creatorProfile({
                    userId: user.id,
                    location: seed.location,
                    startingPrice: seed.startingPrice,
                    verified: seed.verified,
                    specialisms: json(seed.specialisms),
                    bio: seed.bio,
                    onboardingCompletedAt: new Date('2025-04-01T00:00:00.000Z'),
                })
            }

            const esther = await User.query().where({ email: 'esther@example.com' }).firstOrFail()
            await this.entitlement(amina.id, 'itta_plus', 'client')
            await this.entitlement(esther.id, 'creator_pro', 'creator')
        })
    }

    private async user (attributes: Record<string, any>) {
        const existing = await User.query().where({ email: attributes.email }).first()

        return await persist(existing, attributes, async () => {
            return await User.factory<UserFactory>().create(attributes)
        })
    }

    private async clientProfile (attributes: Record<string, any>) {
        const existing = await ClientProfile.query().where({ userId: attributes.userId }).first()

        return await persist(existing, attributes, async () => {
            return await ClientProfile.factory().create(attributes)
        })
    }

    private async creatorProfile (attributes: Record<string, any>) {
        const existing = await CreatorProfile.query().where({ userId: attributes.userId }).first()

        return await persist(existing, attributes, async () => {
            return await CreatorProfile.factory().create(attributes)
        })
    }

    private async entitlement (userId: string, plan: string, audience: string) {
        const attributes = {
            userId,
            plan,
            audience,
            status: 'active',
            source: 'admin',
            activatedAt: new Date('2026-01-01T00:00:00.000Z'),
            expiresAt: null,
            revokedAt: null,
        }
        const existing = await Entitlement.query().where({ userId, plan }).first()

        return await persist(existing, attributes, async () => {
            return await Entitlement.factory<EntitlementFactory>().create(attributes as never)
        })
    }
}

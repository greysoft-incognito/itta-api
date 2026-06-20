import { ClientProfile } from 'src/app/models/ClientProfile'
import { ClientProfileFactory } from '../factories/ClientProfileFactory'
import { CreatorProfile } from 'src/app/models/CreatorProfile'
import { CreatorProfileFactory } from '../factories/CreatorProfileFactory'
import { Entitlement } from 'src/app/models/Entitlement'
import { EntitlementFactory } from '../factories/EntitlementFactory'
import { Seeder } from '@arkstack/database'
import { User } from 'src/app/models/User'
import { UserFactory } from '../factories/UserFactory'

/**
 * The demo population. Nothing is hard-coded except the two fixed demo-login
 * accounts (so the frontend's "demo login" works); every other user — and all of
 * their profile content — is faker-generated, so the cast differs every fresh
 * seed. Downstream seeders relate to this population by querying by role, never
 * by a hard-coded email.
 */
const CREATOR_COUNT = 6
const CLIENT_COUNT = 6

export class IttaDemoIdentitySeeder extends Seeder {
    public async run (): Promise<void> {
        await User.transaction(async () => {
            // Fixed accounts for the demo-login button (password: "password", from
            // the factory). Showcase entitlements so the demo shows Pro/Plus state.
            const demoCreator = await this.account('creator', 'creator@itta.demo.ng')
            const demoClient = await this.account('client', 'client@itta.demo.ng')
            await this.entitlement(demoCreator.id, 'creator_pro', 'creator')
            await this.entitlement(demoClient.id, 'itta_plus', 'client')

            for (let i = 0; i < CREATOR_COUNT; i++) await this.account('creator')
            for (let i = 0; i < CLIENT_COUNT; i++) await this.account('client')
        })
    }

    /**
     * Create (or reuse) a user of `role` with its role-profile. Passing `email`
     * pins a deterministic demo-login account; otherwise the factory generates a
     * faker identity. The factory hashes "password", so all accounts share it.
     */
    private async account (role: 'creator' | 'client', email?: string): Promise<User> {
        const existing = email ? await User.query().where({ email }).first() : null
        const user = existing ?? await User.factory<UserFactory>().create({
            role,
            ...(email ? { email } : {}),
        })
        if (!existing) await user.makeFashionId()

        if (role === 'creator') {
            if (!(await CreatorProfile.query().where({ userId: user.id }).first())) {
                await CreatorProfile.factory<CreatorProfileFactory>().create({ userId: user.id } as never)
            }
        } else if (!(await ClientProfile.query().where({ userId: user.id }).first())) {
            await ClientProfile.factory<ClientProfileFactory>().create({ userId: user.id } as never)
        }

        return user
    }

    private async entitlement (userId: string, plan: string, audience: string): Promise<void> {
        if (await Entitlement.query().where({ userId, plan }).first()) return

        await Entitlement.factory<EntitlementFactory>().create({
            userId, plan, audience, status: 'active', source: 'admin',
            activatedAt: new Date(), expiresAt: null, revokedAt: null,
        } as never)
    }
}

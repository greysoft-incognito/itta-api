import { ClientProfile } from 'src/app/models/ClientProfile'
import { ClientProfileFactory } from '../factories/ClientProfileFactory'
import { Entitlement } from 'src/app/models/Entitlement'
import { EntitlementFactory } from '../factories/EntitlementFactory'
import { Seeder } from '@arkstack/database'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { SellerProfileFactory } from '../factories/SellerProfileFactory'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { TailorProfileFactory } from '../factories/TailorProfileFactory'
import { User } from 'src/app/models/User'
import { UserFactory } from '../factories/UserFactory'
import { UserRole } from 'src/app/support/roles'

/**
 * The demo population. Nothing is hard-coded except the two fixed demo-login
 * accounts (so the frontend's "demo login" works); every other user — and all of
 * their profile content — is faker-generated, so the cast differs every fresh
 * seed. Downstream seeders relate to this population by querying by role, never
 * by a hard-coded email.
 */
const TAILOR_COUNT = 6
const CLIENT_COUNT = 6
const SELLER_COUNT = 6
const CURATOR_COUNT = 6

export class IttaDemoIdentitySeeder extends Seeder {
    public async run(): Promise<void> {
        await User.transaction(async () => {
            // Fixed accounts for the demo-login button (password: "password", from
            // the factory). Showcase entitlements so the demo shows Pro/Plus state.
            const demoTailor = await this.account('tailor', 'tailor@itta.demo.ng')
            const demoClient = await this.account('client', 'client@itta.demo.ng')
            const demoSeller = await this.account('seller', 'seller@itta.demo.ng')
            // The demo curator is an ordinary client account marked as a curator
            // (fixed code) so the demo-login lands on a working /curator surface.
            const demoCurator = await this.account('client', 'curator@itta.demo.ng')
            if (!demoCurator.getAttribute('curationCode')) {
                await demoCurator.fill({ curationCode: 'CUR-DEMO1' }).save()
            }
            await this.entitlement(demoTailor.id, 'tailor_pro', 'tailor')
            await this.entitlement(demoClient.id, 'itta_plus', 'client')
            await this.entitlement(demoSeller.id, 'itta_plus', 'seller')
            await this.entitlement(demoCurator.id, 'itta_plus', 'curator')

            for (let i = 0; i < TAILOR_COUNT; i++) await this.account('tailor')
            for (let i = 0; i < CLIENT_COUNT; i++) await this.account('client')
            for (let i = 0; i < SELLER_COUNT; i++) await this.account('seller')
            for (let i = 0; i < CURATOR_COUNT; i++) await this.account('curator')
        })
    }

    /**
     * Create (or reuse) a user of `role` with its role-profile. Passing `email`
     * pins a deterministic demo-login account; otherwise the factory generates a
     * faker identity. The factory hashes "password", so all accounts share it.
     */
    private async account(role: UserRole, email?: string): Promise<User> {
        const existing = email ? await User.query().where({ email }).first() : null
        const user = existing ?? await User.factory<UserFactory>().create({
            role,
            ...(email ? { email } : {}),
        })
        if (!existing) await user.makeFashionId()

        if (role === 'tailor') {
            if (!(await TailorProfile.query().where({ userId: user.id }).first())) {
                await TailorProfile.factory<TailorProfileFactory>().create({ userId: user.id } as never)
            }
        } else if (role === 'seller') {
            if (!(await SellerProfile.query().where({ userId: user.id }).first())) {
                await SellerProfile.factory<SellerProfileFactory>().create({ userId: user.id } as never)
            }
        } else if (!(await ClientProfile.query().where({ userId: user.id }).first())) {
            // client + curator (curator has no profile model yet — Phase 15) get a client profile.
            await ClientProfile.factory<ClientProfileFactory>().create({ userId: user.id } as never)
        }

        // Curators are identified by a curation code (Phase 15), not the role.
        if (role === 'curator' && !user.getAttribute('curationCode')) {
            await user.fill({
                curationCode: `CUR-${user.id.replace(/-/g, '').slice(0, 6).toUpperCase()}`,
            }).save()
        }

        return user
    }

    private async entitlement(userId: string, plan: string, audience: string): Promise<void> {
        if (await Entitlement.query().where({ userId, plan }).first()) return

        await Entitlement.factory<EntitlementFactory>().create({
            userId, plan, audience, status: 'active', source: 'admin',
            activatedAt: new Date(), expiresAt: null, revokedAt: null,
        } as never)
    }
}

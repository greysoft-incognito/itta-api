import { faker, seedAvatarMedia } from './IttaDemoSeederSupport'

import { ClientProfile } from 'src/app/models/ClientProfile'
import { ClientProfileFactory } from '../factories/ClientProfileFactory'
import { Entitlement } from 'src/app/models/Entitlement'
import { EntitlementFactory } from '../factories/EntitlementFactory'
import type { Model } from '@arkstack/database'
import { Seeder } from '@arkstack/database'
import { SellerProfile } from 'src/app/models/SellerProfile'
import { SellerProfileFactory } from '../factories/SellerProfileFactory'
import { TailorProfile } from 'src/app/models/TailorProfile'
import { TailorProfileFactory } from '../factories/TailorProfileFactory'
import { User } from 'src/app/models/User'
import { UserFactory } from '../factories/UserFactory'
import { UserRole } from 'src/app/support/roles'

/**
 * The demo population. Nothing is hard-coded except the four fixed demo-login
 * accounts (so the frontend's "demo login" works); every other user — and all of
 * their profile content — is faker-generated, so the cast differs every fresh
 * seed. Downstream seeders relate to this population by querying by role, never
 * by a hard-coded email.
 *
 * Population: 10 tailors, 10 clients, 10 sellers, and a single curator (the demo
 * curator — a client account bearing a curation code, per Phase 15). Every
 * profile gets a real avatar (Media) and an active entitlement so Pro/Plus state
 * shows across the app.
 */
const TAILOR_COUNT = 9
const CLIENT_COUNT = 9
const SELLER_COUNT = 9
// The lone curator is the fixed demo account below; no extra curators are seeded.
const CURATOR_COUNT = 0

export class IttaDemoIdentitySeeder extends Seeder {
    public async run(): Promise<void> {
        await User.transaction(async () => {
            // Fixed accounts for the demo-login button (password: "password", from
            // the factory). The demo curator is an ordinary client account marked
            // with a fixed curation code so demo-login lands on a working /curator
            // surface. Every account() call also seeds an avatar + entitlement.
            await this.account('tailor', 'tailor@itta.demo.ng')
            await this.account('client', 'client@itta.demo.ng')
            await this.account('seller', 'seller@itta.demo.ng')
            const demoCurator = await this.account('client', 'curator@itta.demo.ng')
            if (!demoCurator.getAttribute('curationCode')) {
                await demoCurator.fill({ curationCode: 'CUR-DEMO1' }).save()
            }

            for (let i = 0; i < TAILOR_COUNT; i++) await this.account('tailor')
            for (let i = 0; i < CLIENT_COUNT; i++) await this.account('client')
            for (let i = 0; i < SELLER_COUNT; i++) await this.account('seller')
            for (let i = 0; i < CURATOR_COUNT; i++) await this.account('curator')
        })
    }

    /**
     * Create (or reuse) a user of `role` with its role-profile, a seeded avatar,
     * and an active entitlement. Passing `email` pins a deterministic demo-login
     * account; otherwise the factory generates a faker identity. The factory
     * hashes "password", so all accounts share it.
     */
    private async account(role: UserRole, email?: string): Promise<User> {
        const existing = email ? await User.query().where({ email }).first() : null
        const user = existing ?? await User.factory<UserFactory>().create({
            role,
            ...(email ? { email } : {}),
        })
        if (!existing) await user.makeFashionId()

        const profile = await this.ensureProfile(role, user)

        // Avatar — profile resources render `avatarMedia.url` directly.
        if (profile && !profile.getAttribute('avatarMediaId')) {
            const media = await seedAvatarMedia(user.id, faker.image.africanFashion({ seed: user.id }))
            await profile.fill({ avatarMediaId: media.id }).save()
        }

        // Curators are identified by a curation code (Phase 15), not the role.
        if (role === 'curator' && !user.getAttribute('curationCode')) {
            await user.fill({
                curationCode: `CUR-${user.id.replace(/-/g, '').slice(0, 6).toUpperCase()}`,
            }).save()
        }

        // Every profile carries an active entitlement (tailors → Pro, everyone
        // else → Plus) so the demo shows subscribed state everywhere.
        await this.entitlement(user.id, role === 'tailor' ? 'tailor_pro' : 'itta_plus', role)

        return user
    }

    /** Ensure the role's profile exists; return it so the caller can attach an avatar. */
    private async ensureProfile(role: UserRole, user: User): Promise<Model | null> {
        if (role === 'tailor') {
            return (await TailorProfile.query().where({ userId: user.id }).first())
                ?? await TailorProfile.factory<TailorProfileFactory>().create({ userId: user.id } as never)
        }
        if (role === 'seller') {
            return (await SellerProfile.query().where({ userId: user.id }).first())
                ?? await SellerProfile.factory<SellerProfileFactory>().create({ userId: user.id } as never)
        }

        // client + curator (curator has no profile model yet — Phase 15) get a client profile.
        return (await ClientProfile.query().where({ userId: user.id }).first())
            ?? await ClientProfile.factory<ClientProfileFactory>().create({ userId: user.id } as never)
    }

    private async entitlement(userId: string, plan: string, audience: string): Promise<void> {
        if (await Entitlement.query().where({ userId, plan }).first()) return

        await Entitlement.factory<EntitlementFactory>().create({
            userId, plan, audience, status: 'active', source: 'admin',
            activatedAt: new Date(), expiresAt: null, revokedAt: null,
        } as never)
    }
}

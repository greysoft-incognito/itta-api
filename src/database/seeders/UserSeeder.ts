import { ClientProfile } from 'src/app/models/ClientProfile'
import { Hash } from '@arkstack/common'
import { Role } from 'src/app/models/Role'
import { Seeder } from '@arkstack/database'
import { User } from 'src/app/models/User'
import { UserRole } from 'src/app/models/UserRole'
import { syncPlanCatalog } from 'src/app/support/features'
import { syncRbacCatalog } from 'src/app/support/permissions'

export class UserSeeder extends Seeder {
    public async run (): Promise<void> {
        // The demo population (10 each of tailor/client/seller + 1 curator, all
        // with profiles/avatars/entitlements) is built by IttaDemoSeeder. Only the
        // operator account is bootstrapped here — no bare, profile-less filler
        // users, which would otherwise inflate the role counts and admin lists.
        await this.createSuperAdmin()
    }

    /**
     * Bootstrap operator: a regular account that holds the `superadmin` role
     * (admins are regular users + ≥1 admin role, not a special account type).
     * Idempotent — safe to re-seed.
     */
    private async createSuperAdmin (): Promise<void> {
        await syncRbacCatalog()
        await syncPlanCatalog()

        const email = 'superadmin@itta.demo.ng'
        let user = await User.query().where({ email }).first()

        if (!user) {
            user = await new User().fill({
                firstName: 'Super',
                lastName: 'Admin',
                email,
                password: await Hash.make('password'),
                role: 'client',
            }).save()
            await new ClientProfile().fill({ userId: user.id }).save()
        }

        const role = await Role.query().where({ key: 'superadmin' }).first()
        if (role) {
            await UserRole.query().firstOrCreate(
                { userId: user.id, roleId: role.id },
                { userId: user.id, roleId: role.id },
            )
        }
    }
}

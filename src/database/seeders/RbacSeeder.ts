import { Seeder } from '@arkstack/database'
import { syncRbacCatalog } from 'src/app/support/permissions'

/**
 * Seeds the admin RBAC catalog: the permission list and the default roles
 * (`superadmin`/`moderator`/`finance`) with their permission bundles. Idempotent
 * — re-running upserts by key. Assigning roles to specific users is an admin
 * action (Phase 12 P12C), not seeded here.
 */
export class RbacSeeder extends Seeder {
    public async run (): Promise<void> {
        await syncRbacCatalog()
    }
}

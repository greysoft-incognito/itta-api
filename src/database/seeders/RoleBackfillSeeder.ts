import { DB } from 'arkormx'
import { Seeder } from '@arkstack/database'

/**
 * Phase 13 one-time backfill: rename legacy `creator` role accounts to `tailor`.
 *
 * Data backfills live in seeders, not migrations — a migration `up()` runs before
 * the schema exists on a fresh database. Idempotent: re-running is a no-op once no
 * `creator` rows remain. The `UserRole` enum still carries `creator` as a legacy
 * value (see create_users_table); run `ark seed RoleBackfillSeeder` on deploy to
 * migrate existing rows. The `creator` enum value is dropped in a later release,
 * once every environment has been backfilled.
 */
export class RoleBackfillSeeder extends Seeder {
    public async run (): Promise<void> {
        await DB.raw('UPDATE "users" SET "role" = \'tailor\' WHERE "role" = \'creator\'')
    }
}

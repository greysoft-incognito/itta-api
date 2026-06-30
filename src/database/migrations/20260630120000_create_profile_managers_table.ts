import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Profile-management grants (Phase 15D).
 *
 * Links a curator (`manager_user_id`) to a profile they manage but do **not** own
 * — the profile keeps its own `user_id` (the owner). Two grant sources: an admin
 * **assignment** or the owner's **delegation** (`granted_by`). `scope` is the set
 * of permissions the grant confers (`catalog`/`orders`/`inbox`/`payouts`); payout
 * access is just one scoped permission. Profiles a curator *creates* are owned
 * outright (`user_id`) and need no grant row. Polymorphic over the profile type so
 * tailor ships now and seller rides the same table later.
 */
export default class CreateProfileManagersTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('profile_managers', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('managerUserId').map('manager_user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('manager')
            table.string('profileType').map('profile_type')
            table.uuid('profileId').map('profile_id')
            table.string('grantedBy').map('granted_by')
            table.uuid('grantedByUserId').nullable().map('granted_by_user_id')
                .foreign().references('users', 'id').onDelete('setNull').as('granted_by_user')
            table.json('scope').nullable()
            table.string('status').default('active')
            table.timestamps()

            table.index(['managerUserId', 'status'])
            table.index(['profileType', 'profileId'])
            // One grant row per (curator, profile); re-granting reuses/reactivates it.
            table.unique(['managerUserId', 'profileType', 'profileId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('profile_managers')
    }
}

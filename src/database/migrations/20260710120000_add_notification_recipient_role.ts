import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Profile-scoped notifications (BACKEND_TODO §8.v). The stream is per-authenticated
 * USER, but a person holds several role profiles (client / tailor / seller) and a
 * notification belongs to the activity of ONE of them — a tailor's job update must
 * not surface (or be read-all'd) on the client side. `recipient_role` tags the
 * intended profile role at emit time; a NULL value is account-level (identity,
 * security) and surfaces for every profile.
 */
export default class AddNotificationRecipientRoleMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('user_notifications', (table) => {
            table.string('recipient_role').nullable()
            // Raw column name: `user_id` was mapped in an earlier migration, so the
            // property alias isn't resolvable from this alterTable.
            table.index(['user_id', 'recipient_role'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('user_notifications', (table) => table.dropColumn('recipient_role'))
    }
}

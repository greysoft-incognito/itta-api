import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Account suspension. A suspended user is blocked at login and has their active
 * sessions revoked; an admin sets/clears it. `suspended_at` null = active.
 */
export default class AddUserSuspensionMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('users', (table) => {
            table.timestamp('suspendedAt').nullable().map('suspended_at')
            table.string('suspensionReason').nullable().map('suspension_reason')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('users', (table) => {
            table.dropColumn('suspendedAt')
            table.dropColumn('suspensionReason')
        })
    }
}

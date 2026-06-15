import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Account lifecycle requests: data exports and account deletions. Both are
 * tracked workflows (status + schedule) rather than immediate destructive
 * operations — a deletion is revocable until its scheduled date.
 */
export default class CreateAccountRequestsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('account_requests', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
            table.string('type')
            table.string('status').default('pending')
            table.timestamp('scheduledFor').nullable().map('scheduled_for')
            table.timestamp('completedAt').nullable().map('completed_at')
            table.string('downloadUrl').nullable().map('download_url')
            table.timestamps('camel', 'snake')

            table.index(['userId', 'type'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('account_requests')
    }
}

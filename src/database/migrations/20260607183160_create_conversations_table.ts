import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A two-party conversation thread scoped to a context: an order (post-acceptance)
 * or a bid (pre-acceptance discussion). Per-participant read marks drive unread
 * counts. One thread per context.
 */
export default class CreateConversationsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('conversations', (table) => {
            table.id('id', 'uuid').primary()
            table.string('contextType').map('context_type')
            table.string('contextId').map('context_id')
            table.uuid('clientId').map('client_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.uuid('providerId').map('provider_id')
                .foreign().references('users', 'id').onDelete('cascade')
            // Timestamps (not strings) so the unread-count comparison against
            // `messages.created_at` is timezone-consistent.
            table.timestamp('clientLastReadAt').nullable().map('client_last_read_at')
            table.timestamp('providerLastReadAt').nullable().map('provider_last_read_at')
            table.timestamp('lastMessageAt').nullable().map('last_message_at')
            table.timestamps()

            table.unique(['contextType', 'contextId'], 'oneThreadPerContext')
            table.index(['clientId'])
            table.index(['providerId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('conversations')
    }
}

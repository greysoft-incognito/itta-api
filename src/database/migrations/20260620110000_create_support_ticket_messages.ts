import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Follow-up messages on a support ticket — the thread between the user and the
 * support team, so triage is a conversation rather than a single response.
 */
export default class CreateSupportTicketMessagesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('support_ticket_messages', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('supportTicketId').map('support_ticket_id')
                .foreign().references('support_tickets', 'id').onDelete('cascade').as('ticket')
                .inverseAlias('messages')
            table.string('authorType').map('author_type')
            table.uuid('authorId').nullable().map('author_id')
            table.string('authorName').nullable().map('author_name')
            table.text('body')
            table.timestamps()

            table.index(['supportTicketId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('support_ticket_messages')
    }
}

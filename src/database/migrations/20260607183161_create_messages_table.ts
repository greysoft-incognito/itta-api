import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Messages within a conversation thread, from the client or the creator, with
 * optional photo attachments (media URLs).
 */
export default class CreateMessagesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('messages', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('conversationId').map('conversation_id')
                .foreign().references('conversations', 'id').onDelete('cascade').as('conversation')
                .inverseAlias('messages')
            table.uuid('senderId').map('sender_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.string('fromRole').map('from_role')
            table.text('body')
            table.json('photoUrls').nullable().map('photo_urls')
            // Snake-cased so the unread-count scope's raw `messages.created_at` resolves.
            table.timestamp('createdAt', { nullable: false, default: 'now()' }).map('created_at')
            table.timestamp('updatedAt', { nullable: false, updatedAt: true }).map('updated_at')
            table.index(['conversationId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('messages')
    }
}

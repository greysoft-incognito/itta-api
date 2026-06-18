import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The creator's "reply with questions" message on a direct sew request, shown to
 * the client. Previously the reply only flipped status to "replied" with no body.
 */
export default class AddRequestReplyMessageMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => {
            table.text('creatorReplyMessage').nullable().map('creator_reply_message')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('direct_sew_requests', (table) => table.dropColumn('creatorReplyMessage'))
    }
}

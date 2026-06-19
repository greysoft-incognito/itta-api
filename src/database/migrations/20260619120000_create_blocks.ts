import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * User blocks: the blocker no longer transacts with the blocked account. Stored
 * user→user (profile ids are resolved to their owning user before insert), unique
 * per pair so a block is idempotent. Enforced on direct sew requests in either
 * direction.
 */
export default class CreateBlocksTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('blocks', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('blockerId').map('blocker_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.uuid('blockedId').map('blocked_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.timestamps('camel', 'snake')

            table.unique(['blockerId', 'blockedId'], 'oneBlockPerPair')
            table.index(['blockedId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('blocks')
    }
}

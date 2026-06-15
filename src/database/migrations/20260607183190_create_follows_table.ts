import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Polymorphic follows: a user follows a creator or client profile. Unique per
 * (follower, target) so a follow is idempotent; follower counts are derived from
 * this table, never stored.
 */
export default class CreateFollowsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('follows', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('followerId').map('follower_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.string('followableType').map('followable_type')
            table.uuid('followableId').map('followable_id')
            table.timestamps('camel', 'snake')

            table.unique(['followerId', 'followableType', 'followableId'], 'oneFollowPerTarget')
            table.index(['followableType', 'followableId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('follows')
    }
}

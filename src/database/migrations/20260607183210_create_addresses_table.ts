import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Shipping / fitting addresses owned by a user. Exactly one default per user is
 * maintained transactionally by the controller.
 */
export default class CreateAddressesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('addresses', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('addresses')
            table.string('label').nullable()
            table.string('recipientName').nullable().map('recipient_name')
            table.string('phone').nullable()
            table.string('line1')
            table.string('line2').nullable()
            table.string('city')
            table.string('state')
            table.string('country').default('NG')
            table.string('postalCode').nullable().map('postal_code')
            table.boolean('isDefault').default(false).map('is_default')
            table.timestamps('camel', 'snake')

            table.index(['userId', 'isDefault'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('addresses')
    }
}

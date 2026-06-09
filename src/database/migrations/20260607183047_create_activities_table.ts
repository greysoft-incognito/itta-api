import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateActivitiesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('activities', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('activities')
            table.string('type')
            table.string('title')
            table.text('description').nullable()
            table.string('icon').nullable()
            table.json('meta').nullable()
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('activities')
    }
}

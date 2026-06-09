import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateMeasurementsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('measurements', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('measurements')
            table.string('label')
            table.json('values')
            table.string('code').nullable().unique()
            table.string('photoUrl').nullable().map('photo_url')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('measurements')
    }
}

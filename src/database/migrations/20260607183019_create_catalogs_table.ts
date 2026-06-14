import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateCatalogsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('catalogs', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('catalogs')
            table.string('name')
            table.string('visibility').default('public')
            table.json('previewSwatches').nullable().map('preview_swatches')
            table.timestamps()

            table.index(['userId'])
            table.index(['visibility'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('catalogs')
    }
}

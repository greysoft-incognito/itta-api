import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateFashionIdsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('fashion_ids', (table) => {
            table.id('id', 'uuid')
            table.string('value').unique().index()
            table.uuidMorphs('resource')
                .map('resource_id', 'resourceId').map('resource_type', 'resourceType')
            table.timestamps()
            table.unique(['resourceType', 'resourceId'], 'fashionIdentity')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('fashion_ids')
    }
}

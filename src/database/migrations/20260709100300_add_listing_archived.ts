import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Owner-only `archived` (unpublish) flag on listings (BACKEND_TODO "Tailor
 * listings management"). Hidden from client discovery, still visible to the
 * owner. Distinct from a catalog's premium `visibility`. Applied to both
 * `designs` and `catalogs`. (View counts live in the polymorphic `views`
 * table — see the create_views_table migration.)
 */
export default class AddListingArchivedMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('designs', (table) => {
            table.boolean('archived').default(false)
            table.index(['archived'])
        })
        schema.alterTable('catalogs', (table) => {
            table.boolean('archived').default(false)
            table.index(['archived'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('designs', (table) => table.dropColumn('archived'))
        schema.alterTable('catalogs', (table) => table.dropColumn('archived'))
    }
}

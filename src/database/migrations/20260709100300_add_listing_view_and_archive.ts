import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Listing management fields (BACKEND_TODO "Tailor listings management"). Adds:
 *  - `view_count` — engagement counter, bumped when the public detail is fetched.
 *  - `archived` — owner-only unpublish state: hidden from client discovery,
 *    still visible to the owner. Distinct from a catalog's premium `visibility`.
 * Applied to both `designs` and `catalogs`.
 */
export default class AddListingViewAndArchiveMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('designs', (table) => {
            table.integer('viewCount').default(0).map('view_count')
            table.boolean('archived').default(false)
            table.index(['archived'])
        })
        schema.alterTable('catalogs', (table) => {
            table.integer('viewCount').default(0).map('view_count')
            table.boolean('archived').default(false)
            table.index(['archived'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('designs', (table) => {
            table.dropColumn('viewCount')
            table.dropColumn('archived')
        })
        schema.alterTable('catalogs', (table) => {
            table.dropColumn('viewCount')
            table.dropColumn('archived')
        })
    }
}

import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * What a creator is (tailor, designer, seller, stylist, …) — set at signup or in
 * the profile — rather than identifying everyone generically as "creator".
 */
export default class AddCreatorTypeMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('creator_profiles', (table) => {
            table.string('creatorType').nullable().map('creator_type')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('creator_profiles', (table) => table.dropColumn('creatorType'))
    }
}

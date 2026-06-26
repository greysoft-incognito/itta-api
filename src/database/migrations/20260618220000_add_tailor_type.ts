import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * What kind of tailor this is (tailor, designer, stylist, fabric-vendor) — set at
 * signup or in the profile.
 */
export default class AddTailorTypeMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_profiles', (table) => {
            table.string('tailorType').nullable().map('tailor_type')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_profiles', (table) => table.dropColumn('tailorType'))
    }
}

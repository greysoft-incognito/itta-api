import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A unique, human-readable handle for tailors, used for pretty public profile
 * URLs (`/tailors/@:handle`). Internal/content references stay on the stable
 * tailor-profile id; the username is resolved to that id at the route layer.
 */
export default class AddTailorUsernameMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_profiles', (table) => {
            table.string('username').nullable().unique()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_profiles', (table) => table.dropColumn('username'))
    }
}

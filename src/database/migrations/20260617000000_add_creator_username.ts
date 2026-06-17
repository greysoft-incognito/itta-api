import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A unique, human-readable handle for creators, used for pretty public profile
 * URLs (`/creators/@:handle`). Internal/content references stay on the stable
 * creator-profile id; the username is resolved to that id at the route layer.
 */
export default class AddCreatorUsernameMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('creator_profiles', (table) => {
            table.string('username').nullable().unique()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('creator_profiles', (table) => table.dropColumn('username'))
    }
}

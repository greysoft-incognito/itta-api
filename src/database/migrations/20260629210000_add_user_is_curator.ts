import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Curator recognition (Phase 15B). An admin-provisioned flag; a curator is an
 * ordinary user (with a default client profile) allowed to own many tailor
 * profiles and switch between them. Not self-serve.
 */
export default class AddUserIsCuratorMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('users', (table) => {
            table.boolean('isCurator').default(false).map('is_curator')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('users', (table) => table.dropColumn('isCurator'))
    }
}

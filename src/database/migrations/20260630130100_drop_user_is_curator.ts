import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Drop the legacy `is_curator` boolean — curator status is now `curation_code`
 * (the previous migration backfilled codes for existing curators), surfaced as a
 * derived `isCurator` via a global scope on `User`.
 */
export default class DropUserIsCuratorMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('users', (table) => table.dropColumn('isCurator'))
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('users', (table) => table.boolean('isCurator').default(false).map('is_curator'))
    }
}

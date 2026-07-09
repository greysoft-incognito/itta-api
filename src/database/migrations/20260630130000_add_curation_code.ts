import { DB, Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Curation code (Phase 15D). Replaces the `is_curator` boolean with a nullable,
 * unique `curation_code`: null = not a curator; a code = an admin-provisioned
 * curator. The code is the shareable token owners hand to a curator when
 * delegating control. `User` derives `isCurator` (= code IS NOT NULL) via a global
 * scope, so existing reads keep working. The old `is_curator` column is dropped in
 * the next migration (this one backfills from it first).
 */
export default class AddCurationCodeMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('users', (table) => {
            table.string('curationCode').nullable().unique().map('curation_code')
        })
    }

    /** Runs after the column exists. Mint a code for every existing curator. */
    public async done (direction: 'up' | 'down'): Promise<void> {
        if (direction !== 'up') return

        await DB.raw(
            'update users set curation_code = \'CUR-\' || upper(substr(md5(id::text), 1, 6)) ' +
            'where is_curator = true and curation_code is null',
        )
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('users', (table) => table.dropColumn('curationCode'))
    }
}

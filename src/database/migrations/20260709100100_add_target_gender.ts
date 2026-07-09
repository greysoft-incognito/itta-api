import { DB, Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Unify the audience-tag field on Design / MarketListing / SewRequest
 * (BACKEND_TODO §29.x). The frontend writes a single
 * `targetGender: 'female' | 'male' | 'unisex'` on every create/edit surface.
 *
 * Adds `target_gender` to the three tables and backfills `designs` from the
 * legacy `audience` field (men→male, women→female, kids/unisex→unisex). The
 * legacy `designs.audience` column is kept for one release (still read + still
 * writable) and dropped later.
 */
export default class AddTargetGenderMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('designs', (table) => {
            table.string('targetGender').nullable().map('target_gender')
            table.index(['targetGender'])
        })
        schema.alterTable('market_listings', (table) => {
            table.string('targetGender').nullable().map('target_gender')
            table.index(['targetGender'])
        })
        schema.alterTable('sew_requests', (table) => {
            table.string('targetGender').nullable().map('target_gender')
        })
    }

    /** Map the legacy audience vocabulary onto target_gender for existing designs. */
    public async done (direction: 'up' | 'down'): Promise<void> {
        if (direction !== 'up') return

        await DB.raw(
            'update designs set target_gender = case audience ' +
            'when \'men\' then \'male\' when \'women\' then \'female\' ' +
            'when \'kids\' then \'unisex\' when \'unisex\' then \'unisex\' else null end ' +
            'where target_gender is null and audience is not null',
        )
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('designs', (table) => table.dropColumn('targetGender'))
        schema.alterTable('market_listings', (table) => table.dropColumn('targetGender'))
        schema.alterTable('sew_requests', (table) => table.dropColumn('targetGender'))
    }
}

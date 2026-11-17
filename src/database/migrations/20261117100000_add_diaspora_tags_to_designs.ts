import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Diaspora-market tags on designs: listed for clients abroad, and the
 * climate (winter, summer or all-season) the piece is made for.
 */
export default class AddDiasporaTagsToDesignsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('designs', (table) => {
            table.boolean('diaspora').default(false)
            table.string('season').nullable()

            table.index(['diaspora', 'season'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('designs', (table) => {
            table.dropColumn('diaspora')
            table.dropColumn('season')
        })
    }
}

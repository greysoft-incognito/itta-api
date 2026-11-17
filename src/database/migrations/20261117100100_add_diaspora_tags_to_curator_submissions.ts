import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Diaspora-market tags a curator sets on a submission, carried onto the
 * public design it becomes.
 */
export default class AddDiasporaTagsToCuratorSubmissionsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('curator_submissions', (table) => {
            table.boolean('diaspora').default(false)
            table.string('season').nullable()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('curator_submissions', (table) => {
            table.dropColumn('diaspora')
            table.dropColumn('season')
        })
    }
}

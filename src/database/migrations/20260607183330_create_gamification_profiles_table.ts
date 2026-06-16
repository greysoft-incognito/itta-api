import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * One server-owned gamification profile per user. Queryable headline fields
 * (coins/xp/tier) are columns; the full profile object — streak, stats, quests,
 * ledgers, prompts, inventory — lives in the `profile` JSON document the engine
 * reads and writes wholesale.
 */
export default class CreateGamificationProfilesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('gamification_profiles', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id').unique()
                .foreign().references('users', 'id').onDelete('cascade').as('user')
            table.string('role')
            table.integer('coins').default(0)
            table.integer('xp').default(0)
            table.string('tierKey').map('tier_key')
            table.json('profile')
            table.timestamps('camel', 'snake')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('gamification_profiles')
    }
}

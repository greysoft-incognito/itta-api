import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Referral attributions. The referral `code` is the referrer's Fashion ID; a
 * referee can be attributed at most once (unique `referee_id`). Coins are
 * recorded here — a signup grant, plus a conversion grant on the referee's
 * first paid order.
 */
export default class CreateReferralsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('referrals', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('referrerId').map('referrer_id')
                .foreign().references('users', 'id').onDelete('cascade').as('referrer')
            table.uuid('refereeId').nullable().unique().map('referee_id')
                .foreign().references('users', 'id').onDelete('cascade').as('referee')
            table.string('refereeName').nullable().map('referee_name')
            table.string('code')
            table.string('status').default('pending')
            table.timestamp('signupAt').nullable().map('signup_at')
            table.timestamp('convertedAt').nullable().map('converted_at')
            table.integer('coinsAwarded').default(0).map('coins_awarded')
            table.timestamps('camel', 'snake')

            table.index(['referrerId', 'status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('referrals')
    }
}

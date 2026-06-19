import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Administrative coin adjustments — the accountable audit trail for manual
 * credits/debits an admin makes to a user's gamification balance. `delta` is the
 * requested change; `applied` is what actually landed after the no-negative clamp.
 */
export default class CreateCoinAdjustmentsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('coin_adjustments', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade')
            table.uuid('adminId').map('admin_id').nullable()
                .foreign().references('users', 'id').onDelete('setNull')
            table.integer('delta')
            table.integer('applied')
            table.integer('balanceAfter').map('balance_after')
            table.text('reason')
            table.timestamps('camel', 'snake')

            table.index(['userId'])
            table.index(['adminId'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('coin_adjustments')
    }
}

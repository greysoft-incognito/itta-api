import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Admin-action audit trail. One row per mutating admin action: who did it, the
 * permission it required, what it acted on, and a meta blob (e.g. before/after).
 * The general accountability log across the whole admin surface — domain-specific
 * records (e.g. `coin_adjustments`, `refunds`) still carry their richer detail.
 */
export default class CreateAdminAuditLogsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('admin_audit_logs', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('adminId').map('admin_id').nullable()
                .foreign().references('users', 'id').onDelete('setNull')
            table.string('permission').nullable()
            table.string('action')
            table.string('targetType').map('target_type').nullable()
            table.string('targetId').map('target_id').nullable()
            table.json('meta').nullable()
            table.timestamps('camel', 'snake')

            table.index(['adminId'])
            table.index(['action'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('admin_audit_logs')
    }
}

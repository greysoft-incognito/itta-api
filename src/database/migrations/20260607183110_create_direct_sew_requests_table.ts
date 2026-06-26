import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateDirectSewRequestsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('direct_sew_requests', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('clientId').map('client_id')
                .foreign().references('users', 'id').onDelete('cascade').as('client')
                .inverseAlias('directSewRequests')
            table.uuid('providerId').map('provider_id')
                .foreign().references('users', 'id').onDelete('cascade').as('provider')
                .inverseAlias('directSewRequestsReceived')

            // What the client wants made, as a typed reference (catalog design,
            // Fashion ID, uploaded photos, or a free description).
            table.json('designReference').map('design_reference')

            // The profile the request was placed against, plus an immutable
            // snapshot of its values/completeness at creation time so later
            // profile edits never rewrite historical requests.
            table.uuid('measurementProfileId').nullable().map('measurement_profile_id')
                .foreign().references('measurements', 'id').onDelete('setNull').as('measurementProfile')
            table.string('snapshotLabel').nullable().map('snapshot_label')
            table.json('snapshotValues').nullable().map('snapshot_values')
            table.integer('snapshotCompleteness').default(0).map('snapshot_completeness')

            table.string('fabricHandling').map('fabric_handling')
            table.string('budgetKind').map('budget_kind')
            table.integer('budgetAmount').nullable().map('budget_amount')
            table.date('desiredDeliveryDate').nullable().map('desired_delivery_date')
            table.text('notes').nullable()

            table.string('status').default('pending')
            table.timestamp('providerRepliedAt').nullable().map('provider_replied_at')
            table.timestamps()

            table.index(['clientId', 'status'])
            table.index(['providerId', 'status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('direct_sew_requests')
    }
}

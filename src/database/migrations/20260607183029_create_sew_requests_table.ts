import { Migration, SchemaBuilder } from '@arkstack/database'

export default class CreateSewRequestsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('sew_requests', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('sewRequests')
            table.string('title')
            table.text('notes').nullable()
            table.json('images').nullable()
            table.json('attachedDesignIds').nullable().map('attached_design_ids')
            table.uuid('attachedFabricId').nullable().map('attached_fabric_id')
                .foreign().references('fabrics', 'id').onDelete('cascade').as('fabric')
                .inverseAlias('sewRequests')
            table.string('attachedFabricTag').nullable().map('attached_fabric_tag')
            table.string('attachedFabricImage').nullable().map('attached_fabric_image')
            table.string('fabricIntent').nullable().map('fabric_intent')
            table.string('fabric').nullable()
            table.string('color').nullable()
            table.string('occasion').nullable()
            table.integer('budgetMin').nullable().map('budget_min')
            table.integer('budgetMax').nullable().map('budget_max')
            table.string('status')
            table.string('location').nullable()
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('sew_requests')
    }
}

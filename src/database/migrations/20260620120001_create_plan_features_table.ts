import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * The capabilities a plan unlocks. `key` is a machine flag the app gates on
 * (functional feature flags), `label`/`description` are the marketing copy, and
 * `included` lets a plan list a feature it does NOT grant (shown crossed-out).
 * `quota` is an optional numeric cap (null = unlimited/not-applicable).
 */
export default class CreatePlanFeaturesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('plan_features', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('planId').map('plan_id')
                .foreign().references('plans', 'id').onDelete('cascade').as('plan')
                .inverseAlias('features')
            table.string('key')
            table.string('label')
            table.text('description').nullable()
            table.boolean('included').default(true)
            table.integer('quota').nullable()
            table.integer('sortOrder').default(0).map('sort_order')
            table.timestamps('camel', 'snake')

            table.index(['planId'])
            table.unique(['planId', 'key'], 'planFeatureKey')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('plan_features')
    }
}

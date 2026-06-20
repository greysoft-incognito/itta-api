import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Subscription plans — the admin-managed catalogue of premium products. `code`
 * is the stable key the rest of the app references; `entitlementPlan` is the
 * entitlement a successful subscription grants (Plus → client, Pro → creator).
 * Amounts are whole naira (kobo only crosses the Paystack wire).
 */
export default class CreatePlansTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('plans', (table) => {
            table.id('id', 'uuid').primary()
            table.string('code').unique()
            table.string('name')
            table.text('description').nullable()
            table.string('audience').default('client')
            table.string('entitlementPlan').map('entitlement_plan')
            table.integer('amount').default(0)
            table.string('currency').default('NGN')
            table.string('interval').default('monthly')
            table.string('paystackPlanCode').nullable().map('paystack_plan_code')
            table.string('status').default('active')
            table.integer('sortOrder').default(0).map('sort_order')
            table.timestamps('camel', 'snake')

            table.index(['status'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('plans')
    }
}

import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * A user's subscription to a plan. Billing is hybrid: each period is a one-time
 * Paystack charge, but the reusable `authorization_code` from the first charge is
 * stored so a later cron can auto-renew (chargeAuthorization) without a redesign.
 * The granted entitlement is what the app actually gates on; this row tracks the
 * billing lifecycle that keeps it alive.
 */
export default class CreateSubscriptionsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('subscriptions', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('subscriptions')
            table.uuid('planId').map('plan_id')
                .foreign().references('plans', 'id').onDelete('restrict').as('plan')
            table.uuid('entitlementId').nullable().map('entitlement_id')
                .foreign().references('entitlements', 'id').onDelete('setNull')
            table.string('status').default('pending')
            table.integer('amount').default(0)
            table.string('currency').default('NGN')
            table.string('interval').default('monthly')
            table.boolean('autoRenew').default(true).map('auto_renew')
            table.boolean('cancelAtPeriodEnd').default(false).map('cancel_at_period_end')
            table.timestamp('currentPeriodStart').nullable().map('current_period_start')
            table.timestamp('currentPeriodEnd').nullable().map('current_period_end')
            table.timestamp('cancelledAt').nullable().map('cancelled_at')
            table.string('authorizationCode').nullable().map('authorization_code')
            table.json('authorizationData').nullable().map('authorization_data')
            table.string('customerEmail').nullable().map('customer_email')
            table.timestamps('camel', 'snake')

            table.index(['userId'])
            table.index(['status'])
            table.index(['currentPeriodEnd'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('subscriptions')
    }
}

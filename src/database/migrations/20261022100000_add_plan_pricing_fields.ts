import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Plan pricing v2 (2026 pricing structure).
 *
 * - `annualAmount`: the yearly price for the same tier (null = monthly only).
 * - `billingEnabled`: false lists the plan with its price but blocks checkout, so
 *   admins can grant it free (launch promo) until paid billing is switched on.
 * - `isDefault`: the plan a role holds with no entitlement (each role's Free plan).
 * - `rank`: tier order within an audience; the highest-ranked plan a user holds
 *   decides their limits and commission.
 * - `commissionBps`: per-transaction-kind commission charged to providers on this
 *   plan ({ sew_job, marketplace, fabric, rental } in basis points). Missing kinds
 *   fall back to the global defaults.
 */
export default class AddPlanPricingFieldsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('plans', (table) => {
            table.integer('annualAmount').nullable().map('annual_amount')
            table.boolean('billingEnabled').default(true).map('billing_enabled')
            table.boolean('isDefault').default(false).map('is_default')
            table.integer('rank').default(0)
            table.json('commissionBps').nullable().map('commission_bps')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('plans', (table) => {
            table.dropColumn('annualAmount')
            table.dropColumn('billingEnabled')
            table.dropColumn('isDefault')
            table.dropColumn('rank')
            table.dropColumn('commissionBps')
        })
    }
}

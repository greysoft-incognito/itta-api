import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Bank details + Paystack transfer recipient for tailor payouts (parity with the
 * seller payout account, P14D). Captured once via `POST /me/tailor/payout-account`
 * and used to send withdrawals as Paystack Transfers. Stored on the profile rather
 * than KYC because KYC only carries a BVN, not transfer-ready account details.
 */
export default class AddTailorPayoutAccountMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_profiles', (table) => {
            table.string('bankCode').nullable().map('bank_code')
            table.string('accountNumber').nullable().map('account_number')
            table.string('accountName').nullable().map('account_name')
            table.string('paystackRecipientCode').nullable().map('paystack_recipient_code')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('tailor_profiles', (table) => {
            table.dropColumn('bank_code')
            table.dropColumn('account_number')
            table.dropColumn('account_name')
            table.dropColumn('paystack_recipient_code')
        })
    }
}

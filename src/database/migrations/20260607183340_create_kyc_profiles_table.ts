import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Per-user identity verification (KYC). `tier` is the highest verified level
 * (0 unverified, 1 basic/NIN, 2 pro/BVN); `status` and `rejectionReason` reflect
 * the latest attempt. Identity fields back Tier 1, bank/address fields Tier 2.
 */
export default class CreateKycProfilesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('kyc_profiles', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id').unique()
                .foreign().references('users', 'id').onDelete('cascade').as('user')
            table.integer('tier').default(0)
            table.string('status').default('unverified')

            // Tier 1 — identity
            table.string('legalName').nullable().map('legal_name')
            table.string('dateOfBirth').nullable().map('date_of_birth')
            table.string('nin').nullable()
            table.string('ninStatus').nullable().map('nin_status')
            table.text('selfieUrl').nullable().map('selfie_url')
            table.string('phone').nullable()

            // Tier 2 — bank + address
            table.string('bvn').nullable()
            table.string('businessAddress').nullable().map('business_address')
            table.string('addressLine1').nullable().map('address_line1')
            table.string('city').nullable()
            table.string('state').nullable()

            table.timestamp('submittedAt').nullable().map('submitted_at')
            table.timestamp('verifiedAt').nullable().map('verified_at')
            table.string('rejectionReason').nullable().map('rejection_reason')
            table.timestamps('camel', 'snake')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('kyc_profiles')
    }
}

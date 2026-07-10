import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * KYC verification sessions (Arkyc / provider-driven). A session belongs to a USER
 * (identity is person-level, §8.w), covers one `step` (identity → Tier 1, address →
 * Tier 2), and tracks the provider session lifecycle. On approval it drives the
 * per-profile `kyc_profiles` tier. Replaces the old synchronous NIN/BVN form flow.
 */
export default class CreateKycVerificationsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('kyc_verifications', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').map('user_id')
            table.string('step')
            table.string('provider')
            table.string('providerSessionId').map('provider_session_id')
            table.text('sessionToken').nullable().map('session_token')
            table.text('verificationUrl').nullable().map('verification_url')
            table.string('vendorData').nullable().map('vendor_data')
            table.string('status').default('not_started')
            table.json('decision').nullable()
            table.json('metadata').nullable()
            table.timestamp('submittedAt').nullable().map('submitted_at')
            table.timestamp('decidedAt').nullable().map('decided_at')
            table.timestamps('camel', 'snake')

            table.index(['user_id', 'step'])
            table.index(['provider_session_id'])
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('kyc_verifications')
    }
}

import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Phase 14: sellers become a first-class account type. A seller stocks the
 * marketplace (ready-mades, fabrics, accessories) under a storefront identity —
 * `businessName` + handle — with server-owned rating/fulfilment aggregates. One
 * profile per user. Payout details live on this profile and are added in P14D.
 */
export default class CreateSellerProfilesTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('seller_profiles', (table) => {
            table.id('id', 'uuid').primary()
            table.uuid('userId').unique().map('user_id')
                .foreign().references('users', 'id').onDelete('cascade').as('user')
                .inverseAlias('sellerProfile')
            table.string('businessName').map('business_name')
            table.string('username').nullable().unique()
            table.string('location').nullable()
            table.uuid('avatarMediaId').nullable().map('avatar_media_id')
                .foreign().references('media', 'id').onDelete('setNull').as('avatar_media')
            table.text('bio').nullable()
            table.json('categories').nullable()
            table.float('rating').default(0)
            table.integer('reviewCount').default(0).map('review_count')
            table.integer('fulfilledCount').default(0).map('fulfilled_count')
            table.float('avgFulfilmentDays').default(0).map('avg_fulfilment_days')
            table.float('reliabilityScore').default(100).map('reliability_score')
            table.integer('followerCount').default(0).map('follower_count')
            table.boolean('verified').default(false)
            table.string('onboardingCompletedAt').nullable().map('onboarding_completed_at')
            // Payout bank details (Phase 14D). `paystackRecipientCode` is the
            // created Paystack transfer recipient; transfers reference it.
            table.string('bankCode').nullable().map('bank_code')
            table.string('accountNumber').nullable().map('account_number')
            table.string('accountName').nullable().map('account_name')
            table.string('paystackRecipientCode').nullable().map('paystack_recipient_code')
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('seller_profiles')
    }
}

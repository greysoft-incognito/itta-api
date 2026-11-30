import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Whether a listing's card shows its sold count and rating to shoppers.
 */
export default class AddShowSocialProofToMarketListingsMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('market_listings', (table) => {
            table.boolean('showSocialProof').default(true).map('show_social_proof')
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.alterTable('market_listings', (table) => table.dropColumn('showSocialProof'))
    }
}

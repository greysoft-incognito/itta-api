import { Migration, SchemaBuilder } from '@arkstack/database'

/**
 * Per-city delivery rate cards (§8.z). Rates are SERVER-OWNED: they vary by
 * city and must change without a frontend deploy, so they are a record rather
 * than a `platform_settings` key/value pair.
 *
 * `city` is stored lowercase and unique; the reserved value `default` is the
 * fallback card used when a city has none of its own.
 */
export default class CreateDeliveryPricingConfigsTableMigration extends Migration {
    public async up (schema: SchemaBuilder): Promise<void> {
        schema.createTable('delivery_pricing_configs', (table) => {
            table.id('id', 'uuid').primary()
            table.string('city').unique()
            table.string('currency').default('NGN')

            // Whole naira, like every other money column in the app.
            table.integer('baseFare').map('base_fare')
            table.float('includedKm').map('included_km')
            table.integer('perKmRate').map('per_km_rate')
            table.json('zoneKm').map('zone_km')
            table.json('sizeSurcharge').map('size_surcharge')
            table.float('surgeMultiplier').default(1).map('surge_multiplier')
            table.integer('minRiderFee').map('min_rider_fee')
            table.integer('maxRiderFee').map('max_rider_fee')
            table.float('platformRate').map('platform_rate')
            table.integer('minPlatformFee').map('min_platform_fee')
            table.integer('roundingStep').map('rounding_step')
            table.boolean('active').default(true)
            table.timestamps()
        })
    }

    public async down (schema: SchemaBuilder): Promise<void> {
        schema.dropTable('delivery_pricing_configs')
    }
}

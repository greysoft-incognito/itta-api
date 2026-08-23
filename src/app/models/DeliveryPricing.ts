import { CastMap, Model } from 'arkormx'

export type DeliveryZone = 'same-area' | 'cross-town' | 'outskirts'
export type ItemSize = 'small' | 'medium' | 'large'

/**
 * DeliveryPricing
 *
 * One city's rate card for the rider network. Rates are server-owned (§8.z) —
 * they vary by city and must change without a frontend deploy — so this is a
 * record rather than a `platform_settings` key/value pair.
 *
 * `city` is lowercase and unique; the reserved value `default` is the fallback
 * card. Read through `src/app/support/delivery-pricing.ts`, never directly.
 */
export class DeliveryPricing extends Model {
    protected static table = 'delivery_pricing_configs'

    /** The city key of the fallback rate card. */
    static readonly DEFAULT_CITY = 'default'

    declare id: string
    declare city: string
    declare currency: string
    declare baseFare: number
    declare includedKm: number
    declare perKmRate: number
    declare zoneKm: Record<DeliveryZone, number>
    declare sizeSurcharge: Record<ItemSize, number>
    declare surgeMultiplier: number
    declare minRiderFee: number
    declare maxRiderFee: number
    declare platformRate: number
    declare minPlatformFee: number
    declare roundingStep: number
    declare active: boolean
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        baseFare: 'base_fare',
        includedKm: 'included_km',
        perKmRate: 'per_km_rate',
        zoneKm: 'zone_km',
        sizeSurcharge: 'size_surcharge',
        surgeMultiplier: 'surge_multiplier',
        minRiderFee: 'min_rider_fee',
        maxRiderFee: 'max_rider_fee',
        platformRate: 'platform_rate',
        minPlatformFee: 'min_platform_fee',
        roundingStep: 'rounding_step',
    }

    protected override casts: CastMap = {
        zoneKm: 'json',
        sizeSurcharge: 'json',
        active: 'boolean',
    }
}

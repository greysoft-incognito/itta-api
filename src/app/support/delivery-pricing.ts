import { DeliveryPricing, DeliveryZone, ItemSize } from '@app/models/DeliveryPricing'

import type { DeliveryLeg } from '@app/models/Shipment'

/**
 * Delivery pricing — the money layer under the rider network (§8.z).
 *
 * THE RULE: what the customer pays CONTAINS what the rider earns.
 *
 *     shippingFee (customer) = riderFee + platformFee (Itta's margin)
 *
 * This module is the authority. `itta/src/utils/delivery-pricing.ts` mirrors
 * the same arithmetic so a pre-quote estimate and the charged figure never
 * disagree by construction — but the frontend marks its output
 * `authoritative: false` and a client-computed figure is NEVER charged. The
 * server re-quotes at charge time.
 *
 * Keep the two implementations in step: the sanity table in BACKEND_TODO §8.z
 * is asserted against this one in `tests/delivery-pricing.test.ts`.
 */

/** How we arrived at a distance — the ladder degrades, it never fails. */
export type DistanceBasis =
    /** Both ends had coordinates. */
    | 'geo'
    /** Same-city banding (same area / cross-town / outskirts). */
    | 'zone'
    /** Nothing to go on; the floor price applies. */
    | 'flat'

export interface PricingCard {
    currency: string
    baseFare: number
    includedKm: number
    perKmRate: number
    zoneKm: Record<DeliveryZone, number>
    sizeSurcharge: Record<ItemSize, number>
    surgeMultiplier: number
    minRiderFee: number
    maxRiderFee: number
    platformRate: number
    minPlatformFee: number
    roundingStep: number
}

/**
 * Fallback rates, used when no card is seeded for the city (or for `default`).
 * Matches the frontend's placeholder card so an unseeded environment still
 * agrees with the UI. UNITS: whole naira, never kobo.
 */
export const DEFAULT_PRICING: PricingCard = {
    currency: 'NGN',
    baseFare: 500,
    includedKm: 2,
    perKmRate: 120,
    zoneKm: { 'same-area': 3, 'cross-town': 8, outskirts: 18 },
    sizeSurcharge: { small: 0, medium: 200, large: 500 },
    surgeMultiplier: 1,
    minRiderFee: 600,
    maxRiderFee: 8_000,
    platformRate: 0.2,
    minPlatformFee: 150,
    roundingStep: 50,
}

export interface QuoteInput {
    leg: DeliveryLeg
    /** Straight-line or routed distance. Omit when unknown. */
    distanceKm?: number | null
    /** Used when `distanceKm` is absent. */
    zone?: DeliveryZone | null
    size?: ItemSize
    /** Rentals are two runs; quote both together so the renter sees one price. */
    roundTrip?: boolean
}

export interface DeliveryQuote {
    currency: string
    riderFee: number
    platformFee: number
    shippingFee: number

    // The "how is this calculated" breakdown.
    baseFare: number
    distanceFee: number
    sizeFee: number
    surgeMultiplier: number
    distanceKm: number
    distanceBasis: DistanceBasis
    runs: number

    /** Always true from the server — this is the figure that may be charged. */
    authoritative: boolean
}

function roundUpTo (value: number, step: number): number {
    if (step <= 0) return Math.round(value)

    return Math.ceil(value / step) * step
}

function clamp (value: number, lo: number, hi: number): number {
    return Math.min(Math.max(value, lo), hi)
}

/** Rentals are quoted as a round trip: out and back are one purchase. */
export function isRoundTripLeg (leg: DeliveryLeg): boolean {
    return leg === 'rental-out' || leg === 'rental-return'
}

/**
 * Great-circle distance in kilometres. Only reached when BOTH ends carry
 * coordinates — which is the exception, not the rule, for Nigerian addresses.
 */
export function haversineKm (
    from: { lat: number, lng: number },
    to: { lat: number, lng: number },
): number {
    const radians = (deg: number) => deg * Math.PI / 180
    const earthRadiusKm = 6371
    const dLat = radians(to.lat - from.lat)
    const dLng = radians(to.lng - from.lng)

    const a = Math.sin(dLat / 2) ** 2
        + Math.cos(radians(from.lat)) * Math.cos(radians(to.lat)) * Math.sin(dLng / 2) ** 2

    return earthRadiusKm * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

/**
 * Resolve a distance from whatever we actually know: geo → zone → flat.
 * A run must ALWAYS be quotable, even with no coordinates at all.
 */
export function resolveDistance (input: QuoteInput, card: PricingCard): { km: number, basis: DistanceBasis } {
    if (typeof input.distanceKm === 'number' && input.distanceKm >= 0) {
        return { km: input.distanceKm, basis: 'geo' }
    }
    if (input.zone) return { km: card.zoneKm[input.zone] ?? card.includedKm, basis: 'zone' }

    return { km: card.includedKm, basis: 'flat' }
}

/**
 * The formula, in one place:
 *
 *     distanceFee = perKmRate × max(0, km − includedKm)
 *     runSubtotal = baseFare + distanceFee + sizeFee
 *     riderFee    = clamp(runSubtotal × surge, minRiderFee, maxRiderFee) × runs
 *     platformFee = max(minPlatformFee, riderFee × platformRate)
 *     shippingFee = roundUp(riderFee + platformFee, roundingStep)
 *
 * Clamping happens PER RUN and then multiplies — otherwise a rental round trip
 * would be squeezed under a single-run ceiling.
 */
export function quoteDelivery (input: QuoteInput, card: PricingCard = DEFAULT_PRICING): DeliveryQuote {
    const { km, basis } = resolveDistance(input, card)
    const runs = input.roundTrip ? 2 : 1

    const distanceFee = Math.round(card.perKmRate * Math.max(0, km - card.includedKm))
    const sizeFee = card.sizeSurcharge[input.size ?? 'small'] ?? 0

    const runSubtotal = card.baseFare + distanceFee + sizeFee
    const perRun = clamp(
        Math.round(runSubtotal * card.surgeMultiplier),
        card.minRiderFee,
        card.maxRiderFee,
    )
    const riderFee = perRun * runs

    const platformFee = Math.max(card.minPlatformFee, Math.round(riderFee * card.platformRate))
    const shippingFee = roundUpTo(riderFee + platformFee, card.roundingStep)

    return {
        currency: card.currency,
        riderFee,
        platformFee,
        shippingFee,
        baseFare: card.baseFare * runs,
        distanceFee: distanceFee * runs,
        sizeFee: sizeFee * runs,
        surgeMultiplier: card.surgeMultiplier,
        distanceKm: km,
        distanceBasis: basis,
        runs,
        authoritative: true,
    }
}

/** Normalise a city name to the stored key. */
export function cityKey (city?: string | null): string {
    return String(city ?? '').trim().toLowerCase()
}

/**
 * The rate card for a city: the city's own row → the `default` row → the
 * built-in {@link DEFAULT_PRICING}. Inactive rows are ignored so a card can be
 * retired without deleting its history.
 */
export async function pricingForCity (city?: string | null): Promise<PricingCard> {
    const key = cityKey(city)

    const row = key
        ? await DeliveryPricing.query().where({ city: key, active: true }).first()
        : null

    const card = row ?? await DeliveryPricing.query()
        .where({ city: DeliveryPricing.DEFAULT_CITY, active: true })
        .first()

    if (!card) return DEFAULT_PRICING

    return {
        currency: card.currency ?? DEFAULT_PRICING.currency,
        baseFare: Number(card.baseFare),
        includedKm: Number(card.includedKm),
        perKmRate: Number(card.perKmRate),
        zoneKm: card.zoneKm ?? DEFAULT_PRICING.zoneKm,
        sizeSurcharge: card.sizeSurcharge ?? DEFAULT_PRICING.sizeSurcharge,
        surgeMultiplier: Number(card.surgeMultiplier),
        minRiderFee: Number(card.minRiderFee),
        maxRiderFee: Number(card.maxRiderFee),
        platformRate: Number(card.platformRate),
        minPlatformFee: Number(card.minPlatformFee),
        roundingStep: Number(card.roundingStep),
    }
}

// Boots the database adapter (and the rest of the container) for direct model use.
import { app } from 'src/core/bootstrap'

import { afterEach, describe, expect, it } from 'vitest'

import { DEFAULT_PRICING, haversineKm, isRoundTripLeg, pricingForCity, quoteDelivery } from 'src/app/support/delivery-pricing'
import { DeliveryPricing } from 'src/app/models/DeliveryPricing'
import { Hash } from '@arkstack/common'
import { User } from 'src/app/models/User'
import apiRequest from 'parasito'
import { auth } from 'src/core/auth-instance'
import { randomUUID } from 'node:crypto'

void app

const cityKeys: string[] = []
const userIds: string[] = []

async function card (city: string, overrides: Record<string, unknown> = {}) {
    const row = await new DeliveryPricing().fill({
        city,
        currency: 'NGN',
        baseFare: DEFAULT_PRICING.baseFare,
        includedKm: DEFAULT_PRICING.includedKm,
        perKmRate: DEFAULT_PRICING.perKmRate,
        zoneKm: DEFAULT_PRICING.zoneKm,
        sizeSurcharge: DEFAULT_PRICING.sizeSurcharge,
        surgeMultiplier: DEFAULT_PRICING.surgeMultiplier,
        minRiderFee: DEFAULT_PRICING.minRiderFee,
        maxRiderFee: DEFAULT_PRICING.maxRiderFee,
        platformRate: DEFAULT_PRICING.platformRate,
        minPlatformFee: DEFAULT_PRICING.minPlatformFee,
        roundingStep: DEFAULT_PRICING.roundingStep,
        active: true,
        ...overrides,
    }).save()
    cityKeys.push(city)

    return row
}

describe('Delivery pricing (P18B)', () => {
    afterEach(async () => {
        for (const city of cityKeys) await DeliveryPricing.query().where({ city }).delete()
        for (const id of userIds) await User.query().where({ id }).delete()
        cityKeys.length = userIds.length = 0
    })

    // The sanity table published in BACKEND_TODO §8.z. If any of these move,
    // the frontend's mirrored estimate in `itta/src/utils/delivery-pricing.ts`
    // has drifted from the server and both must be changed together.
    // The table states DISTANCES, so it is driven by `distanceKm` (geo basis).
    // Note the zone bands are not always the same number: `same-area` assumes
    // 3km, so a zone-basis same-area run is ₦620, not the ₦600 of a true 2km run.
    it.each([
        { name: 'same area, small (2km)', km: 2, size: 'small', rider: 600, itta: 150, customer: 750 },
        { name: 'cross-town, small (8km)', km: 8, size: 'small', rider: 1_220, itta: 244, customer: 1_500 },
        { name: 'cross-town, large (8km)', km: 8, size: 'large', rider: 1_720, itta: 344, customer: 2_100 },
        { name: 'outskirts, small (18km)', km: 18, size: 'small', rider: 2_420, itta: 484, customer: 2_950 },
    ])('matches the published rate table — $name', ({ km, size, rider, itta, customer }) => {
        const quote = quoteDelivery({
            leg: 'garment-to-client',
            distanceKm: km,
            size: size as never,
        })

        expect(quote.riderFee).toBe(rider)
        expect(quote.platformFee).toBe(itta)
        expect(quote.shippingFee).toBe(customer)
        // The customer's charge always CONTAINS the rider's earnings.
        expect(quote.shippingFee).toBeGreaterThanOrEqual(quote.riderFee)
    })

    it('prices a zone band from its assumed distance, not the table’s example km', () => {
        // same-area assumes 3km → one chargeable km beyond the 2km included.
        const quote = quoteDelivery({ leg: 'garment-to-client', zone: 'same-area', size: 'small' })

        expect(quote.distanceKm).toBe(3)
        expect(quote.riderFee).toBe(620)
    })

    it('clamps per run so a round trip is not squeezed under the single-run ceiling', () => {
        const roundTrip = quoteDelivery({
            leg: 'rental-out', zone: 'cross-town', size: 'medium', roundTrip: true,
        })

        // The §8.z table's fifth row: rental round trip, cross-town, medium.
        expect(roundTrip.runs).toBe(2)
        expect(roundTrip.riderFee).toBe(2_840)
        expect(roundTrip.platformFee).toBe(568)
        expect(roundTrip.shippingFee).toBe(3_450)

        // Exactly twice the one-way rider fee — the clamp applied per run, then
        // multiplied. Clamping the total instead would cap it at maxRiderFee.
        const oneWay = quoteDelivery({ leg: 'rental-out', zone: 'cross-town', size: 'medium' })
        expect(roundTrip.riderFee).toBe(oneWay.riderFee * 2)
    })

    it('degrades geo → zone → flat so a run is always quotable', () => {
        const geo = quoteDelivery({ leg: 'garment-to-client', distanceKm: 8 })
        expect(geo.distanceBasis).toBe('geo')
        expect(geo.distanceKm).toBe(8)

        const zone = quoteDelivery({ leg: 'garment-to-client', zone: 'cross-town' })
        expect(zone.distanceBasis).toBe('zone')
        expect(zone.distanceKm).toBe(8)

        // Nothing to go on at all — the floor price still produces a quote.
        const flat = quoteDelivery({ leg: 'garment-to-client' })
        expect(flat.distanceBasis).toBe('flat')
        expect(flat.riderFee).toBe(DEFAULT_PRICING.minRiderFee)
        expect(flat.shippingFee).toBeGreaterThan(0)
    })

    it('never charges below the rider floor or above the run ceiling', () => {
        const tiny = quoteDelivery({ leg: 'garment-to-client', distanceKm: 0 })
        expect(tiny.riderFee).toBe(DEFAULT_PRICING.minRiderFee)

        const enormous = quoteDelivery({ leg: 'garment-to-client', distanceKm: 5_000 })
        expect(enormous.riderFee).toBe(DEFAULT_PRICING.maxRiderFee)
    })

    it('resolves a city card, then the default card, then the built-in rates', async () => {
        // No rows at all → built-in defaults.
        expect((await pricingForCity('lagos')).baseFare).toBe(DEFAULT_PRICING.baseFare)

        await card('default', { baseFare: 700 })
        expect((await pricingForCity('lagos')).baseFare, 'unknown city falls back to the default card').toBe(700)

        await card('lagos', { baseFare: 900 })
        expect((await pricingForCity('Lagos')).baseFare, 'city lookup is case-insensitive').toBe(900)

        // A retired card is ignored rather than deleted.
        await DeliveryPricing.query().where({ city: 'lagos' }).update({ active: false })
        expect((await pricingForCity('lagos')).baseFare).toBe(700)
    })

    it('measures a real distance between two coordinates', () => {
        // Ikeja → Lekki, roughly 20km apart.
        const km = haversineKm({ lat: 6.6018, lng: 3.3515 }, { lat: 6.4698, lng: 3.5852 })

        expect(km).toBeGreaterThan(20)
        expect(km).toBeLessThan(35)
    })

    it('treats both rental legs as round trips', () => {
        expect(isRoundTripLeg('rental-out')).toBe(true)
        expect(isRoundTripLeg('rental-return')).toBe(true)
        expect(isRoundTripLeg('garment-to-client')).toBe(false)
        expect(isRoundTripLeg('parcel-to-buyer')).toBe(false)
    })

    it('serves the rate card and an authoritative quote over HTTP', async () => {
        await card('default', { baseFare: 500 })

        const rates = await apiRequest(app).get('/api/delivery/pricing')
        expect(rates.status, rates.text).toBe(200)
        expect(rates.body.data.currency).toBe('NGN')
        expect(rates.body.data.baseFare).toBe(500)
        expect(rates.body.data.zoneKm['cross-town']).toBe(8)

        const quote = await apiRequest(app).post('/api/delivery/quote')
            .send({ leg: 'garment-to-client', zone: 'cross-town', size: 'small' })
        expect(quote.status, quote.text).toBe(200)
        expect(quote.body.data.riderFee).toBe(1_220)
        expect(quote.body.data.shippingFee).toBe(1_500)
        // The server's figure is the only one that may be charged.
        expect(quote.body.data.authoritative).toBe(true)
        expect(quote.body.data.distanceBasis).toBe('zone')
    })

    it('rejects an unknown leg rather than quoting it', async () => {
        const quote = await apiRequest(app).post('/api/delivery/quote').send({ leg: 'teleport' })

        expect(quote.status).toBe(422)
    })

    it('upgrades to a geo quote from the caller’s own saved addresses', async () => {
        const user = await new User().fill({
            firstName: 'Quote', lastName: 'Caller',
            email: `quote-${randomUUID()}@example.com`,
            password: await Hash.make('password123'), role: 'client',
        }).save()
        userIds.push(user.id)
        const token = (await auth.create(user)).token

        const make = async (lat: number | null, lng: number | null) => {
            const res = await apiRequest(app).post('/api/me/addresses').auth(token).send({
                line1: '1 Test Road', city: 'Lagos', state: 'Lagos', country: 'NG', lat, lng,
            })
            expect(res.status, res.text).toBe(201)

            return res.body.data.id as string
        }

        const from = await make(6.6018, 3.3515)
        const to = await make(6.4698, 3.5852)

        const geo = await apiRequest(app).post('/api/delivery/quote').auth(token)
            .send({ leg: 'garment-to-client', fromAddressId: from, toAddressId: to })
        expect(geo.status, geo.text).toBe(200)
        expect(geo.body.data.distanceBasis).toBe('geo')
        expect(geo.body.data.distanceKm).toBeGreaterThan(20)

        // One end without coordinates cannot be measured, so the ladder drops a
        // rung rather than refusing to price the run.
        const partial = await make(null, null)
        const zoned = await apiRequest(app).post('/api/delivery/quote').auth(token)
            .send({ leg: 'garment-to-client', fromAddressId: from, toAddressId: partial, zone: 'same-area' })
        expect(zoned.status, zoned.text).toBe(200)
        expect(zoned.body.data.distanceBasis).toBe('zone')
    })
})

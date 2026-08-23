import { DeliveryZone, ItemSize } from '@app/models/DeliveryPricing'
import {
    QuoteInput,
    cityKey,
    haversineKm,
    isRoundTripLeg,
    pricingForCity,
    quoteDelivery,
} from '@app/support/delivery-pricing'

import { Address } from '@app/models/Address'
import { BaseController } from '@controllers/BaseController'
import DeliveryPricingResource from 'src/app/http/resources/DeliveryPricingResource'
import DeliveryQuoteResource from 'src/app/http/resources/DeliveryQuoteResource'
import type { DeliveryLeg } from '@app/models/Shipment'

const LEGS: DeliveryLeg[] = [
    'fabric-to-tailor', 'garment-to-client', 'rental-out', 'rental-return', 'parcel-to-buyer',
]
const ZONES: DeliveryZone[] = ['same-area', 'cross-town', 'outskirts']
const SIZES: ItemSize[] = ['small', 'medium', 'large']

/**
 * DeliveryController
 *
 * The money layer under the rider network (§8.z). Rates are server-owned —
 * they vary by city and must change without a frontend deploy — so the client
 * reads the card from here and treats its own arithmetic as display-only.
 *
 * `quote` is the AUTHORITATIVE figure. The frontend computes an identical
 * estimate locally for pre-quote display and marks it `authoritative: false`;
 * a client-computed figure is never charged, and the server re-quotes at
 * charge time.
 */
export default class DeliveryController extends BaseController {
    /** GET /delivery/pricing — the rate card for the caller's city. */
    async pricing () {
        const city = cityKey(this.query.city as string | undefined)
            || cityKey(await this.callerCity())
        const card = await pricingForCity(city)

        return new DeliveryPricingResource({ ...card, city: city || 'default' }).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * POST /delivery/quote — the authoritative figure, with the full breakdown
     * so the UI can explain the number.
     */
    async quote () {
        const data = await this.validate({
            leg: ['required', 'string', `in:${LEGS.join(',')}`],
            fromAddressId: ['nullable', 'string'],
            toAddressId: ['nullable', 'string'],
            size: ['nullable', `in:${SIZES.join(',')}`],
            zone: ['nullable', `in:${ZONES.join(',')}`],
            roundTrip: ['nullable', 'boolean'],
            city: ['nullable', 'string'],
        })

        const leg = data.leg as DeliveryLeg
        const [from, to] = await this.endpoints(data.fromAddressId, data.toAddressId)

        // The city drives which rate card applies: prefer an explicit value,
        // then the pickup end, then the dropoff end.
        const city = cityKey(data.city) || cityKey(from?.city) || cityKey(to?.city)
        const card = await pricingForCity(city)

        const input: QuoteInput = {
            leg,
            distanceKm: this.distanceBetween(from, to),
            zone: (data.zone ?? null) as DeliveryZone | null,
            size: (data.size ?? 'small') as ItemSize,
            // Rentals are two runs quoted together so the renter sees one price.
            roundTrip: data.roundTrip ?? isRoundTripLeg(leg),
        }

        return new DeliveryQuoteResource(quoteDelivery(input, card)).additional({
            status: 'success',
            message: 'OK',
            code: 200,
        })
    }

    /**
     * Coordinates upgrade a quote to `geo` banding. Both ends must carry them —
     * with one end missing there is nothing to measure, so the caller's `zone`
     * (or the flat floor) takes over.
     */
    private distanceBetween (from: Address | null, to: Address | null): number | null {
        if (from?.lat == null || from?.lng == null) return null
        if (to?.lat == null || to?.lng == null) return null

        return haversineKm(
            { lat: Number(from.lat), lng: Number(from.lng) },
            { lat: Number(to.lat), lng: Number(to.lng) },
        )
    }

    /**
     * Resolve the two address ends. Quoting is a read, and an address the
     * caller cannot see simply does not contribute — the ladder degrades to
     * `zone`/`flat` rather than 403ing a price.
     */
    private async endpoints (fromId?: string | null, toId?: string | null) {
        return Promise.all([this.ownedAddress(fromId), this.ownedAddress(toId)])
    }

    private async ownedAddress (id?: string | null): Promise<Address | null> {
        const userId = this.ctx.req.user?.id
        if (!id || !userId) return null

        return Address.query().where({ id, userId }).first()
    }

    /** The caller's default address city, when they have one. */
    private async callerCity (): Promise<string | null> {
        const userId = this.ctx.req.user?.id
        if (!userId) return null

        const address = await Address.query().where({ userId, isDefault: true }).first()

        return address?.city ?? null
    }
}

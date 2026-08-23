import { Resource } from 'resora'

/**
 * The rate card for a city — what the frontend needs to render an honest
 * pre-quote estimate. Rates are server-owned and vary by city, so this is
 * fetched rather than compiled into the app.
 */
export default class DeliveryPricingResource extends Resource {
    data () {
        return {
            city: this.city,
            currency: this.currency,
            baseFare: this.baseFare,
            includedKm: this.includedKm,
            perKmRate: this.perKmRate,
            zoneKm: this.zoneKm,
            sizeSurcharge: this.sizeSurcharge,
            surgeMultiplier: this.surgeMultiplier,
            minRiderFee: this.minRiderFee,
            maxRiderFee: this.maxRiderFee,
            platformRate: this.platformRate,
            minPlatformFee: this.minPlatformFee,
            roundingStep: this.roundingStep,
        }
    }
}

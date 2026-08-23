import { Resource } from 'resora'

/**
 * An authoritative delivery quote. `shippingFee` is what the customer pays and
 * it CONTAINS `riderFee`; the remainder is Itta's margin. The breakdown fields
 * back the UI's "how is this calculated" disclosure.
 */
export default class DeliveryQuoteResource extends Resource {
    data () {
        return {
            currency: this.currency,
            riderFee: this.riderFee,
            platformFee: this.platformFee,
            shippingFee: this.shippingFee,

            baseFare: this.baseFare,
            distanceFee: this.distanceFee,
            sizeFee: this.sizeFee,
            surgeMultiplier: this.surgeMultiplier,
            distanceKm: this.distanceKm,
            distanceBasis: this.distanceBasis,
            runs: this.runs,

            // Always true here: a client-computed estimate is never charged.
            authoritative: true,
        }
    }
}

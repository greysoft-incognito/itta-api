/**
 * When money is collected, as opposed to how much (that is the rate cards in
 * `delivery_pricing_configs` and the commission matrix in `platform_settings`).
 *
 * Charge TIMING is a product decision that differs by market and by how much
 * trust the platform has in a given cohort, so it lives in config rather than
 * being hard-coded into the booking flow.
 */

/**
 * Where in a rental's life its delivery fee is collected.
 *
 * - `booking`    — upfront, in the same charge as the rental fee and deposit.
 * - `collection` — when the rider actually collects the item for the outbound
 *                  run, so the renter is not out of pocket for a booking the
 *                  owner may still decline.
 */
export type RentalDeliveryChargePoint = 'booking' | 'collection'

export default () => {
  return {
    rental: {
      /**
       * Default `booking`: the delivery fee is charged alongside the deposit.
       *
       * A rental round trip is quoted as ONE figure covering both the
       * `rental-out` and `rental-return` runs (§8.z), so splitting it across two
       * moments would mean either charging half a quote or re-quoting the return
       * leg weeks later at rates that may have moved. Collecting it upfront with
       * the deposit keeps one quote to one charge.
       *
       * Unlike the deposit, this is never refunded — it pays for runs that were
       * actually ridden — so it is deliberately NOT part of `Rental.deposit`.
       */
      deliveryFee: env('RENTAL_DELIVERY_CHARGE_AT', 'booking') as RentalDeliveryChargePoint,
    },
    sewOrder: {
      /** Hours an accepted sew order waits for the client's payment before it is cancelled. */
      paymentWindowHours: Number(env('SEW_ORDER_PAYMENT_WINDOW_HOURS', 72)),
    },
  }
}

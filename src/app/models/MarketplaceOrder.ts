import { CastMap, Model } from 'arkormx'

import { Address } from './Address'
import { MoneyCast } from './Casts/MoneyCast'
import { OrderLine } from './OrderLine'
import { User } from './User'

export type MarketplaceOrderStatus =
    | 'pending_payment' | 'paid' | 'fulfilling' | 'shipped' | 'delivered' | 'cancelled' | 'refunded'

/**
 * MarketplaceOrder
 *
 * A buyer's purchase from one seller. Carries the destination (a shipping
 * address, or a tailor for shipped-to-tailor fabric), commercial totals,
 * payment reference, and fulfilment status. Distinct from the sew-job [[Job]].
 */
export class MarketplaceOrder extends Model {
    protected static table = 'marketplace_orders'

    declare id: string
    declare buyerId: string
    declare sellerId: string
    declare addressId?: string | null
    declare shipToProviderId?: string | null
    declare sewRequestId?: string | null
    declare subtotal: number
    declare shippingFee: number
    declare buyerCommission: number
    declare total: number
    declare currency: string
    declare status: MarketplaceOrderStatus
    declare fulfilmentStatus: string
    declare paymentReference?: string | null
    declare trackingNumber?: string | null
    declare paidAt?: string | null
    declare shippedAt?: string | null
    declare deliveredAt?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        buyerId: 'buyer_id',
        sellerId: 'seller_id',
        addressId: 'address_id',
        shipToProviderId: 'ship_to_provider_id',
        sewRequestId: 'sew_request_id',
        shippingFee: 'shipping_fee',
        buyerCommission: 'buyer_commission',
        fulfilmentStatus: 'fulfilment_status',
        paymentReference: 'payment_reference',
        trackingNumber: 'tracking_number',
        paidAt: 'paid_at',
        shippedAt: 'shipped_at',
        deliveredAt: 'delivered_at',
    }

    protected override casts: CastMap = {
        subtotal: MoneyCast,
        shippingFee: MoneyCast,
        buyerCommission: MoneyCast,
        total: MoneyCast,
    }

    lines () {
        return this.hasMany(OrderLine, 'orderId', 'id')
    }

    buyer () {
        return this.belongsTo(User, 'buyerId', 'id')
    }

    seller () {
        return this.belongsTo(User, 'sellerId', 'id')
    }

    address () {
        return this.belongsTo(Address, 'addressId', 'id')
    }
}

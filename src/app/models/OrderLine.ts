import { CastMap, Model } from 'arkormx'

import { MoneyCast } from './Casts/MoneyCast'

/**
 * OrderLine
 *
 * A single product line on a marketplace order, with snapshotted name, variant,
 * unit price and line total.
 */
export class OrderLine extends Model {
    protected static table = 'order_lines'

    declare id: string
    declare orderId: string
    declare marketListingId?: string | null
    declare listableType: string
    declare listableId: string
    declare name: string
    declare variant?: Record<string, unknown> | null
    declare quantity: number
    declare unitPrice: number
    declare lineTotal: number
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        orderId: 'order_id',
        marketListingId: 'market_listing_id',
        listableType: 'listable_type',
        listableId: 'listable_id',
        unitPrice: 'unit_price',
        lineTotal: 'line_total',
    }

    protected override casts: CastMap = {
        variant: 'json',
        unitPrice: MoneyCast,
        lineTotal: MoneyCast,
    }
}

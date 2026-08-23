import { Model } from 'arkormx'

import type { ShipmentStatus } from './Shipment'

/**
 * ShipmentEvent
 *
 * Append-only audit trail for a {@link Shipment} — the rows the client's
 * delivery timeline renders. Nothing derives a status from an adjacent signal:
 * if there is no event, the step has not happened.
 */
export class ShipmentEvent extends Model {
    protected static table = 'shipment_events'

    declare id: string
    declare shipmentId: string
    declare status: ShipmentStatus
    declare at: string
    declare note?: string | null
    declare byRole?: 'rider' | 'admin' | 'system' | null
    declare byName?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        shipmentId: 'shipment_id',
        byRole: 'by_role',
        byName: 'by_name',
    }
}

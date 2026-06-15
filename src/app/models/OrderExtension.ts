import { Model } from 'arkormx'

export type ExtensionStatus = 'pending' | 'approved' | 'denied' | 'withdrawn'

/**
 * OrderExtension
 *
 * A creator's request to push an order's promised date, plus the client's
 * decision. The original promised date stays immutable on the order; only the
 * live promised date moves when an extension is approved.
 */
export class OrderExtension extends Model {
    protected static table = 'order_extensions'

    declare id: string
    declare orderId: string
    declare fromPromisedDate?: string | null
    declare toPromisedDate: string
    declare reason?: string | null
    declare status: ExtensionStatus
    declare respondedAt?: string | null
    declare sewerNote?: string | null
    declare newHardStopDate?: string | null
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        orderId: 'order_id',
        fromPromisedDate: 'from_promised_date',
        toPromisedDate: 'to_promised_date',
        respondedAt: 'responded_at',
        sewerNote: 'sewer_note',
        newHardStopDate: 'new_hard_stop_date',
    }
}

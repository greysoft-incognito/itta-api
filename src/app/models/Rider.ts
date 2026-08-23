import { CastMap, Model } from 'arkormx'

import { User } from './User'

export type RiderVehicle = 'bike' | 'car' | 'van' | 'foot'

/**
 * Rider
 *
 * An Itta courier. Admin-provisioned only — riders never self-register — so a
 * row is always created alongside its `User`. `online` gates offer matching and
 * `activeShipmentId` enforces the v1 rule that a rider carries exactly one run
 * at a time (`POST /shipments/:id/accept` 409s when it is set).
 */
export class Rider extends Model {
    protected static table = 'riders'

    declare id: string
    declare userId: string
    declare vehicle: RiderVehicle
    declare plateNumber?: string | null
    declare city: string
    declare online: boolean
    declare activeShipmentId?: string | null
    declare active: boolean
    declare completedRuns: number
    declare failedRuns: number
    declare rating: number
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        plateNumber: 'plate_number',
        activeShipmentId: 'active_shipment_id',
        completedRuns: 'completed_runs',
        failedRuns: 'failed_runs',
    }

    protected override casts: CastMap = {
        online: 'boolean',
        active: 'boolean',
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    /** A rider only receives offers while active, online and free. */
    isAvailable (): boolean {
        return Boolean(this.active) && Boolean(this.online) && !this.activeShipmentId
    }
}

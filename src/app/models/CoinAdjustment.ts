import { Model } from 'arkormx'
import { User } from './User'

/**
 * CoinAdjustment
 *
 * Audit record of an admin manually crediting/debiting a user's gamification
 * coins. `delta` is requested, `applied` is the clamped result, `balanceAfter` is
 * the resulting balance. The coin movement itself also lands in the profile's
 * coin ledger; this row adds admin accountability (who/why).
 */
export class CoinAdjustment extends Model {
    protected static table = 'coin_adjustments'

    declare id: string
    declare userId: string
    declare adminId?: string | null
    declare delta: number
    declare applied: number
    declare balanceAfter: number
    declare reason: string
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        adminId: 'admin_id',
        balanceAfter: 'balance_after',
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }
}

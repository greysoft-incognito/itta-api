import { Model } from 'arkormx'
import { User } from './User'

export type ReferralStatus = 'pending' | 'converted' | 'expired'

/**
 * Referral
 *
 * One referrer → referee attribution. Created `pending` when a referee signs up
 * with a referrer's code, and flipped to `converted` (with a coin bonus) on the
 * referee's first paid order.
 */
export class Referral extends Model {
    protected static table = 'referrals'

    declare id: string
    declare referrerId: string
    declare refereeId?: string | null
    declare refereeName?: string | null
    declare code: string
    declare status: ReferralStatus
    declare signupAt?: string | null
    declare convertedAt?: string | null
    declare coinsAwarded: number
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        referrerId: 'referrer_id',
        refereeId: 'referee_id',
        refereeName: 'referee_name',
        signupAt: 'signup_at',
        convertedAt: 'converted_at',
        coinsAwarded: 'coins_awarded',
    }

    referrer () {
        return this.belongsTo(User, 'referrerId', 'id')
    }

    referee () {
        return this.belongsTo(User, 'refereeId', 'id')
    }
}

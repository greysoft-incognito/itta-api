import { CastMap, Model } from 'arkormx'

import { GamificationProfile as Profile } from '@app/support/gamification/types'
import { User } from './User'

/**
 * GamificationProfile
 *
 * Persistence for a user's gamification state. `coins`/`xp`/`tierKey` are
 * denormalized columns for queries/leaderboards; `profile` is the authoritative
 * full document the engine operates on.
 */
export class GamificationProfile extends Model {
    protected static table = 'gamification_profiles'

    declare id: string
    declare userId: string
    declare role: string
    declare coins: number
    declare xp: number
    declare tierKey: string
    declare profile: Profile
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        tierKey: 'tier_key',
    }

    protected override casts: CastMap = {
        profile: 'json',
    }

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }
}

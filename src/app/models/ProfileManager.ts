import { CastMap, Model } from 'arkormx'

import { User } from './User'

export type ProfileManagerScope = 'catalog' | 'orders' | 'inbox' | 'payouts'
export type GrantSource = 'admin' | 'owner'
export type ProfileManagerStatus = 'active' | 'revoked'

/**
 * ProfileManager
 *
 * A grant letting a curator (`managerUserId`) manage a profile owned by another
 * user — created by admin **assignment** or owner **delegation** (`grantedBy`).
 * `scope` enumerates the permissions the grant confers; `payouts` gates whether
 * the curator may operate the profile's withdrawals (money still settles to the
 * owner's account). The owning profile is referenced polymorphically by
 * `profileType` (model name, e.g. `TailorProfile`) + `profileId`. See
 * {@link src/app/support/profile-managers}.
 */
export class ProfileManager extends Model {
    protected static table = 'profile_managers'

    declare id: string
    declare managerUserId: string
    declare profileType: string
    declare profileId: string
    declare grantedBy: GrantSource
    declare grantedByUserId: string | null
    declare scope: ProfileManagerScope[]
    declare status: ProfileManagerStatus
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        managerUserId: 'manager_user_id',
        profileType: 'profile_type',
        profileId: 'profile_id',
        grantedBy: 'granted_by',
        grantedByUserId: 'granted_by_user_id',
    }

    protected override casts: CastMap = {
        scope: 'json',
    }

    manager () {
        return this.belongsTo(User, 'managerUserId', 'id')
    }
}

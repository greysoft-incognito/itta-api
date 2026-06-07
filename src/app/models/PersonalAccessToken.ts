import { PersonalAccessToken as BasePersonalAccessToken } from '@arkstack/auth'
import { QueryBuilder } from 'arkormx'
import { User } from './User'

export class PersonalAccessToken extends BasePersonalAccessToken {
    declare name: string
    declare token: string
    declare abilities: string[]
    declare deviceInfo: Record<string, unknown>
    declare lastUsedAt: Date
    declare expiresAt: Date
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        userId: 'user_id',
        deviceInfo: 'device_info',
        lastUsedAt: 'last_used_at',
        isCurrent: 'is_current',
        expiresAt: 'expires_at',
    }

    protected override casts = {
        meta: 'json',
        isCurrent: 'boolean'
    } as const

    user () {
        return this.belongsTo(User, 'userId')
    }

    public scopeCurrent (query: QueryBuilder<PersonalAccessToken>, current?: PersonalAccessToken) {
        return query.addSelect(`id = '${current?.id ?? 'xx-xx-xx-xx'}' as is_current`)
    }
}

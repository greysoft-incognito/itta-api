import { Model } from 'arkormx'

/** An atomic admin capability (e.g. `support.manage`). `*` is the wildcard. */
export class Permission extends Model {
    protected static table = 'permissions'

    declare id: string
    declare key: string
    declare description?: string | null
    declare createdAt: Date
    declare updatedAt: Date
}

import { Model } from 'arkormx'

/**
 * Setting
 *
 * A single operator-tunable platform setting (key → string value). Read/written
 * through `src/app/support/settings.ts`, which coerces values and applies env
 * fallbacks. Editable from the admin dashboard.
 */
export class Setting extends Model {
    protected static table = 'platform_settings'

    declare id: string
    declare key: string
    declare value: string
    declare createdAt: Date
    declare updatedAt: Date
}

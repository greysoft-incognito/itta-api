import { CastMap, Model } from 'arkormx'

import { Plan } from './Plan'

/**
 * PlanFeature
 *
 * A capability a plan unlocks. `key` is the machine flag the app gates on (see
 * {@link src/app/support/features}); `label`/`description` are the marketing copy.
 * `included` false lists a feature the plan does NOT grant (shown crossed-out);
 * `quota` is an optional numeric cap (null = unlimited / not-applicable).
 */
export class PlanFeature extends Model {
    protected static table = 'plan_features'

    declare id: string
    declare planId: string
    declare key: string
    declare label: string
    declare description?: string | null
    declare included: boolean
    declare quota?: number | null
    declare sortOrder: number
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        planId: 'plan_id',
        sortOrder: 'sort_order',
    }

    protected override casts: CastMap = {
        included: 'boolean',
    }

    plan () {
        return this.belongsTo(Plan, 'planId', 'id')
    }
}

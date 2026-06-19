import { Resource } from 'resora'

/**
 * CoinAdjustmentResource
 *
 * One admin coin-adjustment audit entry.
 */
export default class CoinAdjustmentResource extends Resource {
    data () {
        return {
            id: this.id,
            userId: this.userId,
            adminId: this.adminId ?? null,
            delta: Number(this.delta ?? 0),
            applied: Number(this.applied ?? 0),
            balanceAfter: Number(this.balanceAfter ?? 0),
            reason: this.resource.getAttribute('reason'),
            createdAt: this.createdAt,
        }
    }
}

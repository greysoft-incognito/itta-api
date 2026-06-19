import { Model } from 'arkormx'

/**
 * Block
 *
 * One user blocking another (both stored as user ids — profile ids are resolved
 * before insert). Unique per pair; enforced on direct sew requests in either
 * direction. See {@link blockedBetween}.
 */
export class Block extends Model {
    protected static table = 'blocks'

    declare id: string
    declare blockerId: string
    declare blockedId: string
    declare createdAt: Date
    declare updatedAt: Date

    protected static columns = {
        blockerId: 'blocker_id',
        blockedId: 'blocked_id',
    }

    /** True if either user has blocked the other. */
    static async blockedBetween (a: string, b: string): Promise<boolean> {
        const row = await this.query()
            .whereRaw('("blocker_id" = ? AND "blocked_id" = ?) OR ("blocker_id" = ? AND "blocked_id" = ?)', [a, b, b, a])
            .first()

        return Boolean(row)
    }
}

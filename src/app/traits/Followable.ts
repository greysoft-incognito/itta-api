import { Model, QueryBuilder } from 'arkormx'

import { Follow } from '@app/models/Follow'
import { MorphManyRelation } from 'arkormx/relationship'
import { stripComputedAttributes } from 'src/app/support/computed-attributes'
import { trait } from '@arkstack/common/utils'

/**
 * Followable
 *
 * Makes a profile model follow-able: the polymorphic `followers` relation, the
 * follow/unfollow/count behaviour, and a `withFollowStats` scope that attaches a
 * DB-computed follower count (and, for a viewer, their follow state).
 *
 * Unlike [[Likeable]] this is an *explicit* scope, not a global one — these
 * profiles are queried in many internal paths (bids, orders, dashboards) that
 * don't need follow stats, so callers opt in via `.scope('withFollowStats', id)`.
 */
export const Followable = trait((Base: typeof Model) => class Followable extends Base {
    protected static override boot (): void {
        // followersCount/following are scope-computed, never columns to persist.
        this.saving((model: Model) => stripComputedAttributes(model, ['followersCount', 'following']))
    }

    public followers (): MorphManyRelation<this, Follow> {
        return this.morphMany(Follow, 'followable', 'followableId', 'followableType')
    }

    /** Attach `followersCount`, plus `following` when a viewer is given. */
    public scopeWithFollowStats (query: QueryBuilder<this>, viewerId?: string) {
        query.withCount({ followers: true })
        if (viewerId) query.withExists({ 'followers as following': (q) => q.where({ followerId: viewerId }) })

        return query
    }

    public async countFollowers (): Promise<number> {
        return this.targetQuery().count()
    }

    public async isFollowedBy (userId: string): Promise<boolean> {
        return this.targetQuery().where({ followerId: userId }).exists()
    }

    /** Idempotently follow; returns true only when a new follow was created. */
    public async follow (userId: string): Promise<boolean> {
        if (!userId) return false // no follower, nothing to record
        const existing = await this.targetQuery().where({ followerId: userId }).first()
        if (existing) return false

        await new Follow().fill({ followerId: userId, ...this.followKeys() }).save()

        return true
    }

    public async unfollow (userId: string): Promise<void> {
        if (!userId) return // no follower, nothing to remove
        await this.targetQuery().where({ followerId: userId }).delete()
    }

    /** The (followableType, followableId) that identifies this profile as a target. */
    private followKeys (): { followableType: string, followableId: string } {
        return { followableType: this.constructor.name, followableId: this.getAttribute('id') as string }
    }

    private targetQuery () {
        return Follow.query().where(this.followKeys())
    }
})

import { Follow, FollowableType } from '@app/models/Follow'

import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import PublicClientProfileCollection from 'src/app/http/resources/PublicClientProfileCollection'
import PublicCreatorProfileCollection from 'src/app/http/resources/PublicCreatorProfileCollection'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { notify, recordActivity } from 'src/app/support/events'
import { perPage } from '@arkstack/common'

interface FollowTarget {
    id: string
    userId: string
}

/**
 * FollowController
 *
 * Follow / unfollow creator and client profiles, and list who the viewer
 * follows. Follows are idempotent and counts are derived from the table.
 */
export default class FollowController extends BaseController {
    async followCreator () {
        return this.follow('CreatorProfile', await this.creatorTarget())
    }

    async unfollowCreator () {
        return this.unfollow('CreatorProfile', await this.creatorTarget())
    }

    async followClient () {
        return this.follow('ClientProfile', await this.clientTarget())
    }

    async unfollowClient () {
        return this.unfollow('ClientProfile', await this.clientTarget())
    }

    /**
     * Profiles the viewer follows, paginated. `?type=clients` switches to followed
     * clients (default: creators). The follow filter runs in the database via
     * `whereHas`, never by loading every follow row.
     */
    async following () {
        const me = this.userId()

        if (String(this.query.type ?? 'creators') === 'clients') {
            const clients = await ClientProfile.query()
                .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
                .whereHas('followers', q => q.where({ followerId: me }))
                .withCount({ followers: true })
                .withExists({ 'followers as following': q => q.where({ followerId: me }) })
                .orderBy([{ createdAt: 'desc' }, { id: 'asc' }])
                .paginate(perPage(this.query))

            return new PublicClientProfileCollection(clients).additional({ status: 'success', message: 'OK', code: 200 })
        }

        const creators = await CreatorProfile.query()
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .whereHas('followers', q => q.where({ followerId: me }))
            .withCount({ followers: true })
            .withExists({ 'followers as following': q => q.where({ followerId: me }) })
            .orderBy([{ createdAt: 'desc' }, { id: 'asc' }])
            .paginate(perPage(this.query))

        return new PublicCreatorProfileCollection(creators).additional({ status: 'success', message: 'OK', code: 200 })
    }

    private async follow (type: FollowableType, target: FollowTarget) {
        const followerId = this.userId()
        if (target.userId === followerId) throw new RequestException('You cannot follow yourself', 422)

        const existing = await Follow.query()
            .where({ followerId, followableType: type, followableId: target.id })
            .first()
        if (!existing) {
            await new Follow().fill({ followerId, followableType: type, followableId: target.id }).save()
            await this.emitFollowEvents(type, target, followerId)
        }

        return this.state(type, target.id, true)
    }

    private async unfollow (type: FollowableType, target: FollowTarget) {
        await Follow.query()
            .where({ followerId: this.userId(), followableType: type, followableId: target.id })
            .delete()

        return this.state(type, target.id, false)
    }

    private async state (type: FollowableType, followableId: string, following: boolean) {
        const followerCount = Number(await Follow.query().where({ followableType: type, followableId }).count())

        return {
            status: 'success',
            message: following ? 'Followed' : 'Unfollowed',
            code: 200,
            data: { following, followerCount },
        }
    }

    private async emitFollowEvents (type: FollowableType, target: FollowTarget, followerId: string): Promise<void> {
        const follower = await User.query().find(followerId)
        const followerName = String(follower?.getAttribute('name') ?? 'Someone')
        const label = type === 'CreatorProfile' ? 'creator' : 'client'

        await recordActivity({
            userId: followerId,
            type: 'CREATOR_FOLLOWED',
            title: 'Followed',
            description: `You followed a ${label}`,
            icon: 'person_add',
            meta: { followableType: type, followableId: target.id },
            dedupeKey: `follow:${type}:${target.id}`,
        })
        await notify({
            userId: target.userId,
            type: 'FOLLOW',
            title: 'New follower',
            description: `${followerName} started following you.`,
            meta: { followerId },
            dedupeKey: `follow:${followerId}:${target.id}`,
        })
    }

    private async creatorTarget (): Promise<FollowTarget> {
        return CreatorProfile.query().findOrFail(String(this.params.creator))
    }

    private async clientTarget (): Promise<FollowTarget> {
        return ClientProfile.query().findOrFail(String(this.params.client))
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}

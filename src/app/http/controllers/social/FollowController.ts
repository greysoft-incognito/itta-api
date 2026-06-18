import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import PublicClientProfileCollection from 'src/app/http/resources/PublicClientProfileCollection'
import PublicCreatorProfileCollection from 'src/app/http/resources/PublicCreatorProfileCollection'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { awardGamification } from '@app/support/gamification/award'
import { notify, recordActivity } from 'src/app/support/events'
import { perPage } from '@arkstack/common'

type FollowTarget = CreatorProfile | ClientProfile

/**
 * FollowController
 *
 * Follow / unfollow creator and client profiles, and list who the viewer
 * follows. The follow behaviour lives on the [[Followable]] trait; this
 * controller orchestrates authorization, events, and responses.
 */
export default class FollowController extends BaseController {
    async followCreator () {
        return this.follow(await this.creatorTarget(), true)
    }

    async unfollowCreator () {
        return this.unfollow(await this.creatorTarget())
    }

    async followClient () {
        return this.follow(await this.clientTarget())
    }

    async unfollowClient () {
        return this.unfollow(await this.clientTarget())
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
                .scope('withFollowStats', me)
                .orderBy([{ createdAt: 'desc' }, { id: 'asc' }])
                .paginate(perPage(this.query))

            return new PublicClientProfileCollection(clients).additional({ status: 'success', message: 'OK', code: 200 })
        }

        const creators = await CreatorProfile.query()
            .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
            .whereHas('followers', q => q.where({ followerId: me }))
            .scope('withFollowStats', me)
            .orderBy([{ createdAt: 'desc' }, { id: 'asc' }])
            .paginate(perPage(this.query))

        return new PublicCreatorProfileCollection(creators).additional({ status: 'success', message: 'OK', code: 200 })
    }

    private async follow (target: FollowTarget, isCreator = false) {
        const followerId = this.userId()
        if (target.userId === followerId) throw new RequestException('You cannot follow yourself', 422)

        if (await target.follow(followerId)) {
            await this.emitFollowEvents(target, followerId)
            // Only following a creator advances the "follow 3 creators" quest; keyed per
            // target so a follow/unfollow/refollow counts that creator just once.
            if (isCreator) {
                await awardGamification(followerId, { type: 'creator-followed', key: `creator-followed:${followerId}:${target.id}` })
            }
        }

        return this.state(target, true)
    }

    private async unfollow (target: FollowTarget) {
        await target.unfollow(this.userId())

        return this.state(target, false)
    }

    private async state (target: FollowTarget, following: boolean) {
        return {
            status: 'success',
            message: following ? 'Followed' : 'Unfollowed',
            code: 200,
            data: { following, followerCount: await target.countFollowers() },
        }
    }

    private async emitFollowEvents (target: FollowTarget, followerId: string): Promise<void> {
        const type = target.constructor.name
        const label = target instanceof CreatorProfile ? 'creator' : 'client'
        const follower = await User.query().find(followerId)
        const followerName = String(follower?.getAttribute('name') ?? 'Someone')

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

    private async creatorTarget (): Promise<CreatorProfile> {
        return CreatorProfile.query().findOrFail(String(this.params.creator))
    }

    private async clientTarget (): Promise<ClientProfile> {
        // `:client` is the client's user id (see ClientProfileController.show).
        return ClientProfile.query().where({ userId: String(this.params.client) }).firstOrFail()
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}

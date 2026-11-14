import { notify, recordActivity } from 'src/app/support/events'

import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import PublicClientProfileCollection from 'src/app/http/resources/PublicClientProfileCollection'
import PublicSellerProfileCollection from 'src/app/http/resources/PublicSellerProfileCollection'
import PublicTailorProfileCollection from 'src/app/http/resources/PublicTailorProfileCollection'
import { RequestException } from '@arkstack/common'
import { SellerProfile } from '@app/models/SellerProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'
import { awardGamification } from '@app/support/gamification/award'
import { perPage } from '@arkstack/common'

type FollowTarget = TailorProfile | ClientProfile | SellerProfile

/**
 * FollowController
 *
 * Follow / unfollow tailor, client and seller profiles, and list who the viewer
 * follows. The follow behaviour lives on the [[Followable]] trait; this
 * controller orchestrates authorization, events, and responses.
 */
export default class FollowController extends BaseController {
  async followTailor() {
    return this.follow(await this.tailorTarget(), true)
  }

  async unfollowTailor() {
    return this.unfollow(await this.tailorTarget())
  }

  async followClient() {
    return this.follow(await this.clientTarget())
  }

  async unfollowClient() {
    return this.unfollow(await this.clientTarget())
  }

  async followSeller() {
    return this.follow(await this.sellerTarget())
  }

  async unfollowSeller() {
    return this.unfollow(await this.sellerTarget())
  }

  /**
   * Profiles the viewer follows, paginated. `?type=clients` or `?type=sellers`
   * switches to followed clients or sellers (default: tailors). The follow filter runs in the database via
   * `whereHas`, never by loading every follow row.
   */
  async following() {
    const me = this.userId()
    const type = String(this.query.type ?? 'tailors')

    if (type === 'sellers') {
      const sellers = await SellerProfile.query()
        .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
        .whereHas('followers', (q) => q.where({ followerId: me }))
        .scope('withFollowStats', me)
        .orderBy([{ createdAt: 'desc' }, { id: 'asc' }])
        .paginate(perPage(this.query))

      return new PublicSellerProfileCollection(sellers).additional({
        status: 'success',
        message: 'OK',
        code: 200,
      })
    }

    if (type === 'clients') {
      const clients = await ClientProfile.query()
        .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
        .whereHas('followers', (q) => q.where({ followerId: me }))
        .scope('withFollowStats', me)
        .orderBy([{ createdAt: 'desc' }, { id: 'asc' }])
        .paginate(perPage(this.query))

      return new PublicClientProfileCollection(clients).additional({
        status: 'success',
        message: 'OK',
        code: 200,
      })
    }

    const tailors = await TailorProfile.query()
      .with(['user.fashionId', 'user.entitlements', 'avatarMedia'])
      .whereHas('followers', (q) => q.where({ followerId: me }))
      .scope('withFollowStats', me)
      .orderBy([{ createdAt: 'desc' }, { id: 'asc' }])
      .paginate(perPage(this.query))

    return new PublicTailorProfileCollection(tailors).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  private async follow(target: FollowTarget, isTailor = false) {
    const followerId = this.userId()

    if (target.userId === followerId) throw new RequestException('You cannot follow yourself', 422)

    if (await target.follow(followerId)) {
      await this.emitFollowEvents(target, followerId)
      // Only following a tailor advances the "follow 3 tailors" quest; keyed per
      // target so a follow/unfollow/refollow counts that tailor just once.
      if (isTailor) {
        await awardGamification(followerId, {
          type: 'tailor-followed',
          key: `tailor-followed:${followerId}:${target.id}`,
        })
      }
    }

    return this.state(target, true)
  }

  private async unfollow(target: FollowTarget) {
    await target.unfollow(this.userId())

    return this.state(target, false)
  }

  private async state(target: FollowTarget, following: boolean) {
    return {
      status: 'success',
      message: following ? 'Followed' : 'Unfollowed',
      code: 200,
      data: { following, followerCount: await target.countFollowers() },
    }
  }

  private async emitFollowEvents(target: FollowTarget, followerId: string): Promise<void> {
    const type = target.constructor.name
    const label =
      type === 'TailorProfile' ? 'tailor' : type === 'SellerProfile' ? 'seller' : 'client'
    const follower = await User.query().find(followerId)
    const followerName = String(follower?.getAttribute('name') ?? 'Someone')

    await recordActivity({
      userId: followerId,
      type: 'TAILOR_FOLLOWED',
      title: 'Followed',
      description: `You followed a ${label}`,
      icon: 'person_add',
      meta: { followableType: type, followableId: target.id },
      dedupeKey: `follow:${type}:${target.id}`,
    })
    await notify({
      userId: target.userId,
      recipientRole:
        type === 'TailorProfile' ? 'tailor' : type === 'SellerProfile' ? 'seller' : 'client',
      type: 'FOLLOW',
      title: 'New follower',
      description: `${followerName} started following you.`,
      meta: { followerId },
      dedupeKey: `follow:${followerId}:${target.id}`,
    })
  }

  private async tailorTarget(): Promise<TailorProfile> {
    return TailorProfile.query().findOrFail(String(this.params.tailor))
  }

  private async clientTarget(): Promise<ClientProfile> {
    // `:client` is the client's user id (see ClientProfileController.show).
    return ClientProfile.query()
      .where({ userId: String(this.params.client) })
      .firstOrFail()
  }

  private async sellerTarget(): Promise<SellerProfile> {
    return SellerProfile.query().findOrFail(String(this.params.seller))
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }
}

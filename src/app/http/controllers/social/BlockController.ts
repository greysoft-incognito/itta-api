import { BaseController } from '@controllers/BaseController'
import { Block } from '@app/models/Block'
import BlockedAccountCollection from 'src/app/http/resources/BlockedAccountCollection'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { RequestException } from '@arkstack/common'
import { User } from '@app/models/User'
import { perPage } from '@arkstack/common'

/**
 * BlockController
 *
 * Block / unblock another account and list who the viewer has blocked. Blocks are
 * stored user→user (creator targets are given as the creator-profile id and
 * resolved to the owning user, mirroring the follow routes). A block stops direct
 * sew requests in either direction (enforced in `DirectSewRequestController`).
 */
export default class BlockController extends BaseController {
    /** Block a creator (`:creator` is the creator-profile id). */
    async blockCreator () {
        return this.block(await this.creatorUserId())
    }

    async unblockCreator () {
        return this.unblock(await this.creatorUserId())
    }

    /** Block a client (`:client` is the client's user id, per the follow routes). */
    async blockClient () {
        return this.block(String(this.params.client))
    }

    async unblockClient () {
        return this.unblock(String(this.params.client))
    }

    /** The accounts the viewer has blocked, with display info for management. */
    async index () {
        const blockerId = this.userId()
        const paginator = await Block.query()
            .where({ blockerId })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .paginate(perPage(this.query))

        const rows = paginator.data.all()
        const blockedIds = rows.map(row => String(row.getAttribute('blockedId')))
        const [users, creators, clients] = await Promise.all([
            blockedIds.length ? User.query().whereIn('id', blockedIds).get() : null,
            blockedIds.length ? CreatorProfile.query().whereIn('userId', blockedIds).get() : null,
            blockedIds.length ? ClientProfile.query().whereIn('userId', blockedIds).get() : null,
        ])
        const nameOf = new Map((users?.all() ?? []).map(u => [String(u.id), String(u.getAttribute('name'))]))
        const creatorOf = new Map((creators?.all() ?? []).map(p => [String(p.getAttribute('userId')), String(p.id)]))
        const clientOf = new Map((clients?.all() ?? []).map(p => [String(p.getAttribute('userId')), String(p.id)]))

        const data = rows.map((row) => {
            const userId = String(row.getAttribute('blockedId'))

            return {
                id: row.id,
                userId,
                name: nameOf.get(userId) ?? 'Account',
                creatorId: creatorOf.get(userId) ?? null,
                clientId: clientOf.get(userId) ?? null,
                createdAt: row.getAttribute('createdAt'),
            }
        })

        return new BlockedAccountCollection(data).additional({
            status: 'success', message: 'OK', code: 200, meta: paginator.meta,
        })
    }

    private async block (blockedId: string) {
        const blockerId = this.userId()
        if (blockedId === blockerId) throw new RequestException('You cannot block yourself', 422)

        await Block.query().firstOrCreate({ blockerId, blockedId }, { blockerId, blockedId })

        return { status: 'success', message: 'Blocked', code: 200, data: { blocked: true } }
    }

    private async unblock (blockedId: string) {
        await Block.query().where({ blockerId: this.userId(), blockedId }).delete()

        return { status: 'success', message: 'Unblocked', code: 200, data: { blocked: false } }
    }

    private async creatorUserId (): Promise<string> {
        const profile = await CreatorProfile.query().findOrFail(String(this.params.creator))

        return String(profile.getAttribute('userId'))
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}

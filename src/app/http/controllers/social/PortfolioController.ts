import { BaseController } from '@controllers/BaseController'
import { CreatorProfile } from '@app/models/CreatorProfile'
import PortfolioCollection from 'src/app/http/resources/PortfolioCollection'
import PortfolioResource from 'src/app/http/resources/PortfolioResource'
import { PortfolioItem } from '@app/models/PortfolioItem'
import { RequestException } from '@arkstack/common'
import { awardGamification } from 'src/app/support/gamification/award'
import { recordActivity } from 'src/app/support/events'

/**
 * PortfolioController
 *
 * Public listing of a creator's portfolio plus the owning creator's
 * create / update / delete / reorder flows.
 */
export default class PortfolioController extends BaseController {
    /** Public: a creator's portfolio in display order. */
    async index () {
        const items = await PortfolioItem.query()
            .where({ creatorId: String(this.params.creator) })
            .orderBy([{ position: 'asc' }, { id: 'asc' }])
            .get()

        return new PortfolioCollection(items).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** Add a portfolio piece (appended to the end by default). */
    async create () {
        const profile = await this.profile()
        const data = await this.validatePiece()
        const position = data.position ?? Number(await PortfolioItem.query().where({ creatorId: profile.id }).count())

        const item = await new PortfolioItem().fill({ ...data, creatorId: profile.id, position }).save()
        await recordActivity({
            userId: this.userId(),
            type: 'PORTFOLIO_ADDED',
            title: 'Portfolio updated',
            description: 'You added a new portfolio piece',
            icon: 'collections',
            meta: { portfolioItemId: item.id },
            dedupeKey: `portfolio:${item.id}`,
        })
        await awardGamification(this.userId(), { type: 'portfolio-published', key: `portfolio-published:${item.id}` })

        return new PortfolioResource(item).additional({
            status: 'success', message: 'Portfolio piece added', code: 201,
        }).response().setStatusCode(201)
    }

    /** Edit a portfolio piece. */
    async update () {
        const item = await this.ownedItem()
        await item.fill(await this.validatePiece()).save()

        return new PortfolioResource(item).additional({ status: 'success', message: 'Portfolio piece updated', code: 200 })
    }

    /** Delete a portfolio piece. */
    async destroy () {
        const item = await this.ownedItem()
        await item.delete()

        return this.ctx.res.status(204).send()
    }

    /** Reorder the creator's portfolio to match the given id order. */
    async reorder () {
        const profile = await this.profile()
        const { order } = await this.validate({ order: ['required', 'array'] })
        const owned = new Set((await PortfolioItem.query().where({ creatorId: profile.id }).get()).all().map(item => item.id))

        await PortfolioItem.transaction(async () => {
            let position = 0
            for (const id of order as unknown[]) {
                if (!owned.has(String(id))) continue
                await PortfolioItem.query().where({ id: String(id) }).update({ position: position++ })
            }
        })

        const items = await PortfolioItem.query()
            .where({ creatorId: profile.id })
            .orderBy([{ position: 'asc' }, { id: 'asc' }])
            .get()

        return new PortfolioCollection(items).additional({ status: 'success', message: 'Portfolio reordered', code: 200 })
    }

    private validatePiece () {
        return this.validate({
            swatch: ['nullable', 'string'],
            imageUrl: ['nullable', 'string'],
            caption: ['nullable', 'string'],
            garmentTag: ['nullable', 'string'],
            position: ['nullable', 'integer', 'min:0'],
        })
    }

    private async profile (): Promise<CreatorProfile> {
        const profile = await CreatorProfile.query().where({ userId: this.userId() }).first()
        if (!profile) throw new RequestException('A creator profile is required', 403)

        return profile
    }

    private async ownedItem (): Promise<PortfolioItem> {
        const profile = await this.profile()
        const item = await PortfolioItem.query()
            .where({ id: String(this.params.portfolioItem), creatorId: profile.id })
            .first()
        if (!item) throw new RequestException('Portfolio item not found', 404)

        return item
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }
}

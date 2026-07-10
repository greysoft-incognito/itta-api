import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { RequestException } from '@arkstack/common'
import { SewRequest } from '@app/models/SewRequest'
import SewRequestCollection from 'src/app/http/resources/SewRequestCollection'
import SewRequestResource from 'src/app/http/resources/SewRequestResource'
import { Bid } from '@app/models/Bid'
import { Job } from '@app/models/Job'
import { TailorProfile } from '@app/models/TailorProfile'
import { assertOwner } from 'src/app/http/authorization'
import { hydrateMedia, syncMedia } from 'src/app/support/media'
import { notify } from 'src/app/support/events'
import { perPage } from '@arkstack/common'
import { POST_HAS_VISUALS_SQL, hydratePostAuthorAvatars, resolvePostVisuals } from 'src/app/support/sew-posts'

const TARGET_GENDERS = ['female', 'male', 'unisex']

/**
 * SewRequestController (public sew posts)
 *
 * Public discovery of open sew posts plus the owning client's create / update /
 * close / `mine` flows. Backs the frontend `sewPostsApi`.
 */
export default class SewRequestController extends BaseController {
    /** Public list of open posts, filterable by tag, search, budget, location. */
    async index () {
        const budgetKind = String(this.query.budgetKind ?? 'all')

        const query = SewRequest.query()
            .with(['user', 'fashionId'])
            .withCount('bids')
            .where({ status: 'open' })
            .whereRaw('taken_down_at IS NULL')
            .when(this.query.clientId, q => q.where({ userId: String(this.query.clientId) }))
            .when(this.query.location, q => q.whereRaw('"location" ILIKE ?', [`%${this.query.location}%`]))
            .when(budgetKind === 'fixed' || budgetKind === 'open', q => q.where({ budgetKind }))
            .when(this.query.search, q => q.whereFullText(['body'], String(this.query.search)))
            .when(this.query.tag, q => q.whereRaw('"tags"::jsonb @> ?::jsonb', [JSON.stringify([this.query.tag])]))
            .when(this.query.targetGender, q => q.where({ targetGender: String(this.query.targetGender) }))
            .when(this.hasVisualsFilter(), q => q.whereRaw(POST_HAS_VISUALS_SQL))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

        const paginator = await query.paginate(perPage(this.query))
        await hydrateMedia(paginator.data.all(), 'SewRequest', 'images', 'imageUrls')
        await hydratePostAuthorAvatars(paginator.data.all())

        return new SewRequestCollection(paginator).additional({
            status: 'success', message: 'OK', code: 200,
        })
    }

    /** A small preview slice of the newest open posts. */
    async preview () {
        const limit = Math.min(Math.max(Number(this.query.limit) || 6, 1), 24)
        const posts = await SewRequest.query()
            .with(['user', 'fashionId'])
            .withCount('bids')
            .where({ status: 'open' })
            .whereRaw('taken_down_at IS NULL')
            .when(this.hasVisualsFilter(), q => q.whereRaw(POST_HAS_VISUALS_SQL))
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .limit(limit)
            .get()
        await hydrateMedia(posts.all(), 'SewRequest', 'images', 'imageUrls')
        await hydratePostAuthorAvatars(posts.all())

        return new SewRequestCollection(posts).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /** The authenticated client's own posts, any status. */
    async mine () {
        const posts = await SewRequest.query()
            .with(['user', 'fashionId'])
            .withCount('bids')
            .where({ userId: this.userId() })
            .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])
            .get()
        await hydrateMedia(posts.all(), 'SewRequest', 'images', 'imageUrls')
        await hydratePostAuthorAvatars(posts.all())

        return new SewRequestCollection(posts).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /**
     * @param sewRequest
     */
    @Bind()
    async show (sewRequest: SewRequest) {
        if (sewRequest.takenDownAt) throw new RequestException('This post is no longer available', 404)
        await sewRequest.load(['user', 'fashionId'])
        await sewRequest.loadCount('bids')
        await hydratePostAuthorAvatars([sewRequest])

        return this.respond(await this.withVisuals(sewRequest))
    }

    /** Create a post (client only). */
    async create () {
        const data = await this.validatePost(true)
        const budget = this.parseBudget(data.budget as Record<string, unknown>)

        const post = await new SewRequest().fill({
            userId: this.userId(),
            body: data.body,
            tags: Array.isArray(data.tags) ? data.tags : [],
            budgetKind: budget.kind,
            budgetAmount: budget.amount,
            desiredDeliveryDays: data.desiredDeliveryDays ?? null,
            location: data.location ?? null,
            taggedStyleIds: data.taggedStyleIds ?? [],
            bidGates: data.bidGates ?? null,
            targetGender: data.targetGender ?? null,
            status: 'open',
        }).save()

        // `images` are uploaded-media ids, attached separately.
        await syncMedia({
            attachableType: 'SewRequest', attachableId: post.id, collection: 'images',
            mediaIds: Array.isArray(data.images) ? data.images.map(String) : [], ownerId: this.userId(),
        })
        await post.load(['user', 'fashionId'])
        await hydratePostAuthorAvatars([post])

        return this.respond(await this.withVisuals(post), 'Your sew post is live', 201)
    }

    /**
     * Update an open post.
     *
     * @param sewRequest
     */
    @Bind()
    async update (sewRequest: SewRequest) {
        assertOwner(sewRequest.userId, this.userId())
        if (sewRequest.status !== 'open') throw new RequestException('A closed post cannot be edited', 422)

        const data = await this.validatePost(false)
        const changes: Record<string, unknown> = { ...data }
        // `images` are media ids, reconciled via attachments (not a column).
        const { images } = data
        delete changes.images
        if (data.budget) {
            const budget = this.parseBudget(data.budget as Record<string, unknown>)
            changes.budgetKind = budget.kind
            changes.budgetAmount = budget.amount
            delete changes.budget
        }

        await sewRequest.fill(changes).save()
        if (Array.isArray(images)) {
            await syncMedia({
                attachableType: 'SewRequest', attachableId: sewRequest.id, collection: 'images',
                mediaIds: images.map(String), ownerId: this.userId(),
            })
        }
        await sewRequest.load(['user', 'fashionId'])
        await sewRequest.loadCount('bids')
        await hydratePostAuthorAvatars([sewRequest])

        return this.respond(await this.withVisuals(sewRequest), 'Post updated')
    }

    /**
     * Close a post to new bids.
     *
     * @param sewRequest
     */
    @Bind()
    async close (sewRequest: SewRequest) {
        assertOwner(sewRequest.userId, this.userId())

        if (sewRequest.status !== 'closed') {
            await sewRequest.fill({ status: 'closed', closedAt: new Date() }).save()
        }
        await sewRequest.load(['user', 'fashionId'])
        await sewRequest.loadCount('bids')
        await hydratePostAuthorAvatars([sewRequest])

        return this.respond(await this.withVisuals(sewRequest), 'Post closed')
    }

    /**
     * Reopen a manually-closed post to new bids (BACKEND_TODO §29.zzz).
     * Rejected once a bid has been accepted — the order surface owns it then.
     *
     * @param sewRequest
     */
    @Bind()
    async reopen (sewRequest: SewRequest) {
        assertOwner(sewRequest.userId, this.userId())
        if (sewRequest.acceptedBidId) {
            throw new RequestException('An awarded post cannot be reopened', 409)
        }

        if (sewRequest.status !== 'open') {
            await sewRequest.fill({ status: 'open', closedAt: null }).save()
        }
        await sewRequest.load(['user', 'fashionId'])
        await sewRequest.loadCount('bids')
        await hydratePostAuthorAvatars([sewRequest])

        return this.respond(await this.withVisuals(sewRequest), 'Post reopened')
    }

    /**
     * Owner-only delete (BACKEND_TODO §8.i). Blocked once a bid is accepted or an
     * order exists; otherwise outstanding bids are withdrawn and their tailors
     * notified before the post is removed.
     *
     * @param sewRequest
     */
    @Bind()
    async destroy (sewRequest: SewRequest) {
        assertOwner(sewRequest.userId, this.userId())

        if (sewRequest.acceptedBidId || await Job.query().where({ postId: sewRequest.id }).first()) {
            throw new RequestException('A post with an accepted bid or an order cannot be deleted', 409)
        }

        const liveBids = (await Bid.query()
            .where({ postId: sewRequest.id })
            .whereIn('status', ['pending', 'shortlisted'])
            .get()).all()

        await SewRequest.transaction(async () => {
            // Outstanding bids are withdrawn (the app models this as `declined`,
            // same as a tailor's own withdraw).
            for (const bid of liveBids) await bid.fill({ status: 'declined' }).save()
            await sewRequest.delete()
        })

        for (const bid of liveBids) {
            const tailorProfile = await TailorProfile.query().find(bid.providerId)
            if (!tailorProfile?.userId) continue
            await notify({
                userId: tailorProfile.userId,
                recipientRole: 'tailor',
                type: 'BID_WITHDRAWN',
                topic: 'bid.post_deleted',
                title: 'Request was deleted',
                description: 'A request you bid on was deleted by the client — your bid has been withdrawn.',
                meta: { bidId: bid.id, side: 'provider' },
                dedupeKey: `bid-post-deleted:${bid.id}`,
            })
        }

        return this.ctx.res.status(204).send()
    }

    /** Whether the request asked to keep only posts that carry a visual. */
    private hasVisualsFilter (): boolean {
        const value = this.query.hasVisuals
        
return value === true || value === 'true' || value === '1'
    }

    private userId (): string {
        return this.ctx.req.user!.id
    }

    private async validatePost (creating: boolean) {
        const rule = creating ? 'required' : 'nullable'

        return this.validate({
            body: [rule, 'string'],
            tags: ['nullable', 'array'],
            budget: [rule, 'object'],
            desiredDeliveryDays: ['nullable', 'integer', 'min:1', 'max:365'],
            location: ['nullable', 'string'],
            images: ['nullable', 'array'],
            taggedStyleIds: ['nullable', 'array'],
            bidGates: ['nullable', 'object'],
            targetGender: ['nullable', `in:${TARGET_GENDERS.join(',')}`],
        })
    }

    private parseBudget (input: Record<string, unknown>): { kind: 'fixed' | 'open', amount: number | null } {
        const kind = String(input.kind ?? '')
        if (kind !== 'fixed' && kind !== 'open') throw new RequestException('budget.kind must be "fixed" or "open"', 422)
        if (kind === 'fixed' && (input.amount == null || !Number.isFinite(Number(input.amount)))) {
            throw new RequestException('A fixed budget requires an amount', 422)
        }

        return { kind, amount: input.amount != null ? Math.trunc(Number(input.amount)) : null }
    }

    private async withVisuals (post: SewRequest): Promise<SewRequest> {
        await hydrateMedia([post], 'SewRequest', 'images', 'imageUrls')
        const hydrated = post.getAttribute('imageUrls') as string[] | undefined
        const images = hydrated && hydrated.length ? hydrated : post.images
        post.setAttribute('visuals', await resolvePostVisuals(images, post.taggedStyleIds))

        return post
    }

    private respond (post: SewRequest, message = 'OK', code = 200) {
        const resource = new SewRequestResource(post).additional({ status: 'success', message, code })

        return code === 200 ? resource : resource.response().setStatusCode(code)
    }
}

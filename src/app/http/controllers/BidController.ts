import { CreatorEligibility, avatarSwatchFor, bidGateFailure } from 'src/app/support/sew-posts'

import { Activity } from '@app/models/Activity'
import { BaseController } from '@controllers/BaseController'
import { Bid } from '@app/models/Bid'
import BidCollection from 'src/app/http/resources/BidCollection'
import BidResource from 'src/app/http/resources/BidResource'
import { Bind } from 'clear-router/decorators'
import { ClientProfile } from '@app/models/ClientProfile'
import { CreatorProfile } from '@app/models/CreatorProfile'
import { Job } from '@app/models/Job'
import JobResource from 'src/app/http/resources/JobResource'
import { RequestException } from '@arkstack/common'
import { SewRequest } from '@app/models/SewRequest'
import { User } from '@app/models/User'
import { UserNotification } from '@app/models/UserNotification'
import { hasPro } from 'src/app/support/entitlements'

const DAY_MS = 24 * 60 * 60 * 1000
const ACTIVE_BID_STATUSES = ['pending', 'shortlisted']

/**
 * BidController
 *
 * Bidding on public sew posts and the transactional acceptance that turns a
 * winning bid into an order. Only domain-safe commands are exposed — there is no
 * unrestricted bid CRUD.
 */
export default class BidController extends BaseController {
    /**
     * List bids on a post. The post owner sees every bid; a creator sees only
     * their own.
     *
     * @param sewRequest
     */
    @Bind()
    async index (sewRequest: SewRequest) {
        const user = this.ctx.req.user!
        const query = Bid.query().where({ postId: sewRequest.id }).orderBy({ id: 'asc' })

        if (sewRequest.userId !== user.id) {
            const profile = await CreatorProfile.query().where({ userId: user.id }).first()
            query.where({ creatorId: profile?.id ?? user.id })
        }

        return new BidCollection(await query.get()).additional({ status: 'success', message: 'OK', code: 200 })
    }

    /**
     * Place a bid on an open post. Enforces the post's eligibility gates and one
     * active bid per creator; the creator identity is snapshotted onto the bid.
     *
     * @param sewRequest
     */
    @Bind()
    async create (sewRequest: SewRequest) {
        if (sewRequest.status !== 'open') throw new RequestException('This post is no longer accepting bids', 422)

        const user = await User.query().findOrFail(this.ctx.req.user!.id)
        const profile = await CreatorProfile.query().where({ userId: user.id }).firstOrFail()
        const pro = await hasPro(user.id)

        const eligibility: CreatorEligibility = {
            rating: Number(profile.rating ?? 0),
            reliabilityScore: Number(profile.reliabilityScore ?? 0),
            completedJobs: Number(profile.completedJobs ?? 0),
            specialisms: profile.specialisms ?? [],
            pro,
        }
        const gateFailure = bidGateFailure(sewRequest.bidGates, eligibility, sewRequest.tags ?? [])
        if (gateFailure) throw new RequestException(gateFailure, 403)

        const existing = await Bid.query()
            .where({ postId: sewRequest.id, creatorId: profile.id })
            .whereIn('status', ACTIVE_BID_STATUSES)
            .first()
        if (existing) throw new RequestException('You already have an active bid on this post', 409)

        const data = await this.validate({
            amount: ['required', 'integer', 'min:0', 'max:2147483647'],
            estimatedDays: ['required', 'integer', 'min:1', 'max:365'],
            message: ['nullable', 'string'],
        })

        const bid = await new Bid().fill({
            postId: sewRequest.id,
            creatorId: profile.id,
            creatorName: String(user.getAttribute('name') ?? ''),
            creatorRating: eligibility.rating,
            creatorProSubscriber: pro,
            creatorAvatarSwatch: avatarSwatchFor(profile.id),
            portfolioSampleSwatches: [avatarSwatchFor(profile.id), avatarSwatchFor(`${profile.id}-x`)],
            amount: data.amount,
            estimatedDays: data.estimatedDays,
            message: data.message ?? null,
            viewedByClient: false,
            status: 'pending',
        }).save()

        await bid.load('fashionId')

        return new BidResource(bid).additional({
            status: 'success', message: 'Bid placed', code: 201,
        }).response().setStatusCode(201)
    }

    /**
     * Shortlist a bid (post owner). Marks it viewed.
     *
     * @param bid
     */
    @Bind()
    async shortlist (bid: Bid) {
        await this.assertPostOwner(bid)
        if (bid.status === 'pending' || bid.status === 'shortlisted') {
            await bid.fill({ status: 'shortlisted', viewedByClient: true }).save()
        }

        return this.respond(bid, 'Bid shortlisted')
    }

    /**
     * Mark a bid as viewed by the client (post owner).
     *
     * @param bid
     */
    @Bind()
    async markViewed (bid: Bid) {
        await this.assertPostOwner(bid)
        if (!bid.viewedByClient) await bid.fill({ viewedByClient: true }).save()

        return this.respond(bid, 'Bid marked viewed')
    }

    /**
     * Withdraw a bid (the bidding creator), unless it is already accepted.
     *
     * @param bid
     */
    @Bind()
    async withdraw (bid: Bid) {
        const profile = await CreatorProfile.query().where({ userId: this.ctx.req.user!.id }).first()
        if (!profile || profile.id !== bid.creatorId) {
            throw new RequestException('You are not allowed to withdraw this bid', 403)
        }
        if (bid.status === 'accepted') throw new RequestException('An accepted bid cannot be withdrawn', 422)

        await bid.fill({ status: 'declined' }).save()

        return this.respond(bid, 'Bid withdrawn')
    }

    /**
     * Accept a bid (post owner). One transaction: accept the bid, decline its
     * siblings, close the post, and create the order with snapshotted commercial
     * terms. Idempotent — re-accepting returns the same bid and order.
     *
     * @param bid
     */
    @Bind()
    async accept (bid: Bid) {
        const post = await this.assertPostOwner(bid)
        const { hardStopDate } = await this.validate({ hardStopDate: ['nullable', 'string'] })
        await bid.load('fashionId')

        // Idempotent: already accepted → return the existing bid + order.
        if (bid.status === 'accepted') {
            const existing = await Job.query().where({ postId: post.id }).first()

            return this.acceptResponse(bid, existing)
        }

        const job = await Bid.transaction(async () => {
            const accepted = await Bid.query().where({ postId: post.id, status: 'accepted' }).first()
            if (accepted) throw new RequestException('Another bid on this post has already been accepted', 422)

            await bid.fill({ status: 'accepted', viewedByClient: true }).save()
            await Bid.query()
                .where({ postId: post.id })
                .whereKeyNot('id', bid.id)
                .whereKeyNot('status', 'declined')
                .update({ status: 'declined' })
            await post.fill({ status: 'closed' }).save()

            return this.createOrder(post, bid, hardStopDate ? String(hardStopDate) : null)
        })

        await this.emitAcceptanceEvents(post, bid)

        return this.acceptResponse(bid, job)
    }

    private async assertPostOwner (bid: Bid): Promise<SewRequest> {
        const post = await SewRequest.query().findOrFail(bid.postId)
        if (post.userId !== this.ctx.req.user!.id) {
            throw new RequestException('You are not allowed to manage bids on this post', 403)
        }

        return post
    }

    /** Build the order (job) row capturing the accepted bid's commercial terms. */
    private async createOrder (post: SewRequest, bid: Bid, hardStopDate: string | null): Promise<Job> {
        const clientProfile = await ClientProfile.query().where({ userId: post.userId }).first()
        const client = await User.query().find(post.userId)
        const startedAt = new Date()
        const dueDate = new Date(startedAt.getTime() + bid.estimatedDays * DAY_MS)
        const title = (post.body.split(/[.!?,]/)[0]?.trim().slice(0, 40)) || 'New sew job'

        return new Job().fill({
            title,
            status: 'active',
            price: bid.amount,
            postId: post.id,
            selectedBidId: bid.id,
            clientId: clientProfile?.id ?? null,
            creatorId: bid.creatorId,
            clientName: (client?.getAttribute('name') as string) ?? null,
            creatorName: bid.creatorName,
            durationDays: bid.estimatedDays,
            startDate: startedAt.toISOString(),
            dueDate: dueDate.toISOString(),
            hardStopDate,
            progress: 0,
            progressUpdates: [],
        }).save()
    }

    private async emitAcceptanceEvents (post: SewRequest, bid: Bid): Promise<void> {
        const creatorProfile = await CreatorProfile.query().find(bid.creatorId)
        const creatorUserId = creatorProfile?.userId

        await Promise.all([
            new Activity().fill({
                userId: post.userId,
                type: 'BID_ACCEPTED',
                title: 'Bid accepted',
                description: `You accepted ${bid.creatorName}'s bid`,
                icon: 'handshake',
                meta: { bidId: bid.id, postId: post.id },
            }).save(),
            creatorUserId
                ? new UserNotification().fill({
                    userId: creatorUserId,
                    type: 'BID_ACCEPTED',
                    title: 'Your bid was accepted',
                    description: 'A client accepted your bid. The order has been created.',
                    meta: { bidId: bid.id, postId: post.id },
                }).save()
                : Promise.resolve(),
        ])
    }

    private acceptResponse (bid: Bid, job: Job | null) {
        return {
            status: 'success',
            message: 'Bid accepted',
            code: 200,
            data: {
                bid: new BidResource(bid).data(),
                order: job ? new JobResource(job).data() : null,
            },
        }
    }

    private respond (bid: Bid, message: string) {
        return new BidResource(bid).additional({ status: 'success', message, code: 200 })
    }
}

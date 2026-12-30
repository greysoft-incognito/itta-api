import { TailorEligibility, avatarSwatchFor, bidGateFailure } from 'src/app/support/sew-posts'
import { type AcceptedDelivery, quoteGarmentDelivery } from 'src/app/support/garment-delivery'
import { notify, recordActivity } from 'src/app/support/events'

import { BaseController } from '@controllers/BaseController'
import { Bid } from '@app/models/Bid'
import BidCollection from 'src/app/http/resources/BidCollection'
import BidResource from 'src/app/http/resources/BidResource'
import { ClientProfile } from '@app/models/ClientProfile'
import { Job } from '@app/models/Job'
import OrderResource from 'src/app/http/resources/OrderResource'
import { RequestException } from '@arkstack/common'
import { SewRequest } from '@app/models/SewRequest'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'
import { createOrder } from 'src/app/support/create-order'
import { FEATURE_KEYS, hasFeature } from 'src/app/support/features'

/**
 * BidController
 *
 * Bidding on public sew posts and the transactional acceptance that turns a
 * winning bid into an order. Only domain-safe commands are exposed — there is no
 * unrestricted bid CRUD.
 */
export default class BidController extends BaseController {
  /**
   * List bids on a post. The post owner sees every bid; a tailor sees only
   * their own.
   *
   * @param sewRequest
   */
  async index() {
    const sewRequest = await this.resolvePost()
    const user = this.ctx.req.user!
    const query = Bid.query().where({ postId: sewRequest.id }).orderBy({ id: 'asc' })

    if (sewRequest.userId !== user.id) {
      const profile = await this.activeTailorProfile()

      query.where({ providerId: profile?.id ?? user.id })
    }

    return new BidCollection(await query.get()).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Shortlisted bids across all of the authenticated client's own posts —
   * the client's "shortlist" surface (no per-post scoping).
   */
  async shortlisted() {
    const user = this.ctx.req.user!
    const postIds = (await SewRequest.query().where({ userId: user.id }).get())
      .all()
      .map((p) => p.id)
    const bids = postIds.length
      ? await Bid.query()
          .whereIn('postId', postIds)
          .where({ status: 'shortlisted' })
          .orderBy({ id: 'desc' })
          .get()
      : []

    return new BidCollection(bids).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * Place a bid on an open post. Enforces the post's eligibility gates and one
   * active bid per tailor; the tailor identity is snapshotted onto the bid.
   *
   * @param sewRequest
   */
  async create() {
    const sewRequest = await this.resolvePost()

    if (sewRequest.status !== 'open')
      throw new RequestException('This post is no longer accepting bids', 422)

    const user = await User.query().findOrFail(this.ctx.req.user!.id)

    // Can't bid on your own post (same person's client + tailor accounts).
    if (sewRequest.userId === user.id) {
      throw new RequestException('You cannot bid on your own post', 422)
    }
    const profile = await this.activeTailorProfile()

    if (!profile) throw new RequestException('You need a tailor profile to bid', 422)
    await this.assertKycTier(1, 'Verify your identity to bid on sew posts.')
    // `pro` gates upgraded-only posts; the plan badge is snapshotted onto the bid.
    const pro = await hasFeature(user.id, FEATURE_KEYS.PREMIUM_REQUESTS, 'tailor')
    const badge = await hasFeature(user.id, FEATURE_KEYS.VERIFIED_BADGE, 'tailor')

    const eligibility: TailorEligibility = {
      rating: Number(profile.rating ?? 0),
      reliabilityScore: Number(profile.reliabilityScore ?? 0),
      completedJobs: Number(profile.completedJobs ?? 0),
      specialisms: profile.specialisms ?? [],
      pro,
    }
    const gateFailure = bidGateFailure(sewRequest.bidGates, eligibility, sewRequest.tags ?? [])

    if (gateFailure) throw new RequestException(gateFailure, 403)

    const existing = await Bid.query()
      .where({ postId: sewRequest.id, providerId: profile.id })
      .whereIn('status', ['pending', 'shortlisted'])
      .first()

    if (existing) throw new RequestException('You already have an active bid on this post', 409)

    const data = await this.validate({
      amount: ['required', 'integer', 'min:1', 'max:2147483647'],
      estimatedDays: ['required', 'integer', 'min:1', 'max:365'],
      message: ['nullable', 'string'],
    })

    const bid = await new Bid()
      .fill({
        postId: sewRequest.id,
        providerId: profile.id,
        providerName: String(user.getAttribute('name') ?? ''),
        providerRating: eligibility.rating,
        providerProSubscriber: badge,
        providerAvatarSwatch: avatarSwatchFor(profile.id),
        portfolioSampleSwatches: [avatarSwatchFor(profile.id), avatarSwatchFor(`${profile.id}-x`)],
        amount: data.amount,
        estimatedDays: data.estimatedDays,
        message: data.message ?? null,
        viewedByClient: false,
        status: 'pending',
      })
      .save()

    await bid.load('fashionId')

    return new BidResource(bid)
      .additional({
        status: 'success',
        message: 'Bid placed',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /**
   * Shortlist a bid (post owner). Marks it viewed.
   *
   * @param bid
   */
  async shortlist() {
    const bid = await this.resolveBid()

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
  async markViewed() {
    const bid = await this.resolveBid()

    await this.assertPostOwner(bid)
    if (!bid.viewedByClient) await bid.fill({ viewedByClient: true }).save()

    return this.respond(bid, 'Bid marked viewed')
  }

  /**
   * Withdraw a bid (the bidding tailor), unless it is already accepted.
   *
   * @param bid
   */
  async withdraw() {
    const bid = await this.resolveBid()
    const profile = await this.activeTailorProfile()

    if (!profile || profile.id !== bid.providerId) {
      throw new RequestException('You are not allowed to withdraw this bid', 403)
    }

    if (bid.status === 'accepted')
      throw new RequestException('An accepted bid cannot be withdrawn', 422)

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
  async accept() {
    const bid = await this.resolveBid()
    const post = await this.assertPostOwner(bid)
    const { hardStopDate, deliveryAddressId } = await this.validate({
      hardStopDate: ['nullable', 'string'],
      // §8.z: a sew order has no delivery address anywhere else, and the
      // client is already being interrupted by the hard-stop sheet, so
      // acceptance is where it costs one field to collect.
      deliveryAddressId: ['nullable', 'string'],
    })

    await bid.load('fashionId')

    // Idempotent: already accepted → return the existing bid + order.
    if (bid.status === 'accepted') {
      const existing = await Job.query().where({ postId: post.id }).first()

      return this.acceptResponse(bid, existing)
    }

    // Quote-and-LOCK: the client sees one delivery figure at the moment they
    // commit and that is the figure charged. Quoted before the transaction
    // so a pricing lookup can never hold the acceptance open.
    const delivery = await quoteGarmentDelivery(
      post.userId,
      bid.providerId,
      deliveryAddressId ? String(deliveryAddressId) : null,
    )

    const job = await Bid.transaction(async () => {
      const accepted = await Bid.query().where({ postId: post.id, status: 'accepted' }).first()

      if (accepted)
        throw new RequestException('Another bid on this post has already been accepted', 422)

      await this.declineSiblings(post.id, bid.id)

      const order = await this.createOrder(
        post,
        bid,
        hardStopDate ? String(hardStopDate) : null,
        delivery,
      )

      // §8.x: stamp the produced order on both the bid and the post so the
      // awarded surfaces can link straight to it.
      await bid.fill({ status: 'accepted', viewedByClient: true, orderId: order.id }).save()
      await post
        .fill({
          status: 'closed',
          closedAt: new Date(),
          acceptedBidId: bid.id,
          orderId: order.id,
        })
        .save()

      return order
    })

    await this.emitAcceptanceEvents(post, bid)

    return this.acceptResponse(bid, job)
  }

  private async resolvePost(): Promise<SewRequest> {
    return SewRequest.query().findOrFail(String(this.params.sewRequest))
  }

  private async resolveBid(): Promise<Bid> {
    return Bid.query().findOrFail(String(this.params.bid))
  }

  /**
   * Decline every other live bid on a post. Iterates rather than issuing a bulk
   * update so it is correct (and does not throw) when there are zero or many
   * siblings.
   */
  private async declineSiblings(postId: string, acceptedBidId: string): Promise<void> {
    const siblings = await Bid.query()
      .where({ postId })
      .whereKeyNot('id', acceptedBidId)
      .whereKeyNot('status', 'declined')
      .get()

    for (const sibling of siblings.all()) await sibling.fill({ status: 'declined' }).save()
  }

  private async assertPostOwner(bid: Bid): Promise<SewRequest> {
    const post = await SewRequest.query().findOrFail(bid.postId)

    if (post.userId !== this.ctx.req.user!.id) {
      throw new RequestException('You are not allowed to manage bids on this post', 403)
    }

    return post
  }

  /** Build the order capturing the accepted bid's commercial terms. */
  private async createOrder(
    post: SewRequest,
    bid: Bid,
    hardStopDate: string | null,
    delivery: AcceptedDelivery,
  ): Promise<Job> {
    const clientProfile = await ClientProfile.query().where({ userId: post.userId }).first()
    const client = await User.query().find(post.userId)
    const title =
      post.body
        .split(/[.!?,]/)[0]
        ?.trim()
        .slice(0, 40) || 'New sew job'

    return createOrder({
      title,
      price: bid.amount,
      clientProfileId: clientProfile?.id ?? null,
      tailorProfileId: bid.providerId,
      clientName: (client?.getAttribute('name') as string) ?? null,
      providerName: bid.providerName,
      promisedDays: bid.estimatedDays,
      hardStopDate,
      postId: post.id,
      selectedBidId: bid.id,
      deliveryAddressId: delivery.addressId,
      deliveryAddress: delivery.snapshot,
      deliveryFee: delivery.fee,
    })
  }

  private async emitAcceptanceEvents(post: SewRequest, bid: Bid): Promise<void> {
    const tailorProfile = await TailorProfile.query().find(bid.providerId)
    const providerUserId = tailorProfile?.userId

    await recordActivity({
      userId: post.userId,
      type: 'BID_ACCEPTED',
      title: 'Bid accepted',
      description: `You accepted ${bid.providerName}'s bid`,
      icon: 'handshake',
      meta: { bidId: bid.id, postId: post.id, side: 'client' },
      dedupeKey: `bid-accepted:${bid.id}`,
    })
    if (providerUserId) {
      await notify({
        userId: providerUserId,
        recipientRole: 'tailor',
        type: 'BID_ACCEPTED',
        title: 'Your bid was accepted',
        description: 'A client accepted your bid. The order starts once they pay.',
        meta: { bidId: bid.id, postId: post.id, side: 'provider' },
        dedupeKey: `bid-accepted:${bid.id}`,
      })
    }
  }

  private async acceptResponse(bid: Bid, job: Job | null) {
    let order = null

    if (job) {
      await job.load('fashionId')
      await job.load({ milestones: (q) => q.orderBy({ position: 'asc' }) })
      order = new OrderResource(job).data()
    }

    return {
      status: 'success',
      message: 'Bid accepted',
      code: 200,
      data: {
        bid: new BidResource(bid).data(),
        order,
      },
    }
  }

  private respond(bid: Bid, message: string) {
    return new BidResource(bid).additional({
      status: 'success',
      message,
      code: 200,
    })
  }
}

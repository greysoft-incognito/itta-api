import {
  DesignReference,
  DirectSewRequest,
  FABRIC_HANDLING,
  FabricHandling,
  SewRequestShipping,
} from '@app/models/DirectSewRequest'
import { KYC_HIGH_VALUE_REQUEST } from 'src/app/support/kyc/tier'

import { Address } from '@app/models/Address'
import { BaseController } from '@controllers/BaseController'
import { Bind } from 'clear-router/decorators'
import { Block } from '@app/models/Block'
import { Design } from '@app/models/Design'
import DirectSewRequestCollection from 'src/app/http/resources/DirectSewRequestCollection'
import DirectSewRequestResource from 'src/app/http/resources/DirectSewRequestResource'
import { Measurement } from '@app/models/Measurement'
import { RequestFabric } from 'src/app/support/request-fabric'
import { RequestException } from '@arkstack/common'
import { RequestedDesigns } from 'src/app/support/requested-designs'
import { StyleEventStyle } from '@app/models/StyleEventStyle'
import { TailorProfile } from '@app/models/TailorProfile'
import { assertOwner } from 'src/app/http/authorization'
import { completenessOf } from 'src/app/support/measurement-zones'
import { notify } from 'src/app/support/events'
import { perPage } from '@arkstack/common'
import { syncMedia } from 'src/app/support/media'

const DESIGN_REFERENCE_KINDS = ['catalog', 'fashion-id', 'upload', 'description']
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

/**
 * DirectSewRequestController
 *
 * Client side of direct (tailor-targeted) sew requests: create with a captured
 * measurement snapshot, list/inspect one's own requests, and cancel a pending
 * one. Referenced tailors, designs, and measurement profiles are validated for
 * existence and visibility to the requesting client.
 */
export default class DirectSewRequestController extends BaseController {
  /** List the authenticated client's requests, newest first. */
  async index() {
    const query = DirectSewRequest.query()
      .with(['fashionId', 'provider.tailorProfile'])
      .whereKey('clientId', this.userId())
      .when(this.query.status, (q) => q.whereKey('status', String(this.query.status) as never))
      .orderBy([{ createdAt: 'desc' }, { id: 'desc' }])

    const paginator = await query.paginate(perPage(this.query))

    await RequestedDesigns.hydrateRequests(paginator.data.all())

    return new DirectSewRequestCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * @param directSewRequest
   */
  @Bind()
  async show(directSewRequest: DirectSewRequest) {
    assertOwner(directSewRequest.clientId, this.userId())
    await this.loadDetails(directSewRequest)

    return new DirectSewRequestResource(directSewRequest).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /** Create a request, snapshotting the client's measurement profile. */
  async create() {
    const data = await this.validate({
      providerId: ['required', 'string'],
      designReference: ['required', 'object'],
      measurementProfileId: ['nullable', 'string'],
      fabricHandling: ['required', `in:${FABRIC_HANDLING.join(',')}`],
      fabric: ['nullable', 'object'],
      budget: ['required', 'object'],
      desiredDeliveryDate: ['nullable', 'string'],
      notes: ['nullable', 'string'],
      shipping: ['nullable', 'object'],
      styleEvent: ['nullable', 'object'],
      deliveryAddressId: ['nullable', 'string'],
    })
    const clientId = this.userId()

    // The client sends the tailor-profile id (the app's "tailor id"); the
    // request is stored against — and the inbox queries by — the tailor's
    // user id, so resolve it here.
    const providerUserId = await this.resolveProviderUserId(data.providerId)

    // Can't request from your own tailor account (same person's two profiles).
    if (providerUserId === clientId) {
      throw new RequestException('You cannot send a request to your own tailor account', 422)
    }

    // A block in either direction makes the tailor unreachable.
    if (await Block.blockedBetween(clientId, providerUserId)) {
      throw new RequestException('This tailor is unavailable', 422)
    }
    const designReference = this.parseDesignReference(
      data.designReference as Record<string, unknown>,
    )

    await this.assertDesignVisible(designReference)
    const shipping = this.parseShipping(data.shipping as Record<string, unknown> | null)
    const fabric =
      data.fabric && data.fabricHandling === 'market-purchase'
        ? await RequestFabric.pick(data.fabric as Record<string, unknown>)
        : null
    const offer = await this.styleEventOffer(
      data.styleEvent as Record<string, unknown> | null,
      data.providerId,
    )
    // A Style Day order is always sewn at the style's event price.
    const budget = offer
      ? { kind: 'fixed', amount: Number(offer.eventPrice) }
      : this.parseBudget(data.budget as Record<string, unknown>)
    // High-value requests need a verified identity: the budget, or for an open
    // budget the tailor's starting price.
    const price = budget.amount ?? (await this.startingPrice(data.providerId))

    if (price > KYC_HIGH_VALUE_REQUEST) {
      await this.assertKycTier(1, 'Verify your identity to send requests over ₦50,000.')
    }
    const profile = await this.loadOwnedProfile(data.measurementProfileId, clientId)
    const deliveryAddressId = await this.ownedAddressId(data.deliveryAddressId, clientId)

    const request = await new DirectSewRequest()
      .fill({
        clientId,
        providerId: providerUserId,
        designReference,
        measurementProfileId: profile?.id ?? null,
        snapshotLabel: profile?.label ?? null,
        snapshotValues: profile?.values ?? {},
        snapshotCompleteness: profile ? completenessOf(profile.values) : 0,
        fabricHandling: data.fabricHandling as FabricHandling,
        fabric,
        budgetKind: budget.kind,
        budgetAmount: budget.amount,
        desiredDeliveryDate: data.desiredDeliveryDate ?? null,
        notes: data.notes ?? null,
        shipping,
        styleEvent: offer?.orderReference() ?? null,
        deliveryAddressId,
        status: 'pending',
      })
      .save()

    // Reference photos arrive as uploaded-media ids.
    await syncMedia({
      attachableType: 'DirectSewRequest',
      attachableId: request.id,
      collection: RequestedDesigns.PHOTO_COLLECTION,
      mediaIds: (designReference.photos ?? []).filter((photo) => UUID.test(photo)),
      ownerId: clientId,
    })
    await this.loadDetails(request)

    // Let the targeted tailor know a request is waiting in their inbox.
    await notify({
      userId: providerUserId,
      recipientRole: 'tailor',
      type: 'REQUEST_NEW',
      title: 'New sew request',
      description: 'A client sent you a direct sew request.',
      meta: { requestId: request.id, side: 'provider' },
      dedupeKey: `request-new:${request.id}`,
    })

    return new DirectSewRequestResource(request)
      .additional({
        status: 'success',
        message: 'Your request was sent',
        code: 201,
      })
      .response()
      .setStatusCode(201)
  }

  /**
   * Cancel a pending request.
   *
   * @param directSewRequest
   */
  @Bind()
  async cancel(directSewRequest: DirectSewRequest) {
    assertOwner(directSewRequest.clientId, this.userId())

    if (directSewRequest.status !== 'pending') {
      throw new RequestException(`A ${directSewRequest.status} request cannot be cancelled`, 422)
    }

    await directSewRequest.fill({ status: 'cancelled' }).save()
    await this.loadDetails(directSewRequest)

    return new DirectSewRequestResource(directSewRequest).additional({
      status: 'success',
      message: 'Request cancelled',
      code: 200,
    })
  }

  /** Load what the client's view of a request shows: its id, tailor and design. */
  private async loadDetails(request: DirectSewRequest): Promise<void> {
    await request.load(['fashionId', 'provider.tailorProfile'])
    await RequestedDesigns.hydrateRequests([request])
  }

  private userId(): string {
    return this.ctx.req.user!.id
  }

  /** Resolve a tailor-profile id to the owning user id (the stored providerId). */
  /** The tailor's starting price in naira, or 0 when they haven't set one. */
  private async startingPrice(tailorProfileId: string): Promise<number> {
    const profile = await TailorProfile.query().where({ id: tailorProfileId }).first()

    return Number(profile?.startingPrice ?? 0)
  }

  private async resolveProviderUserId(tailorProfileId: string): Promise<string> {
    const profile = await TailorProfile.query().where({ id: tailorProfileId }).first()

    if (!profile) throw new RequestException('The selected tailor is unavailable', 422)

    return String(profile.getAttribute('userId'))
  }

  /** Validate the design reference shape and keep only its allowed fields. */
  private parseDesignReference(input: Record<string, unknown>): DesignReference {
    const kind = String(input.kind ?? '')

    if (!DESIGN_REFERENCE_KINDS.includes(kind)) {
      throw new RequestException(
        `designReference.kind must be one of: ${DESIGN_REFERENCE_KINDS.join(', ')}`,
        422,
      )
    }

    return {
      kind: kind as DesignReference['kind'],
      designId: input.designId ? String(input.designId) : undefined,
      fashionId: input.fashionId ? String(input.fashionId) : undefined,
      photos: Array.isArray(input.photos) ? input.photos.map(String) : undefined,
      description: input.description ? String(input.description) : undefined,
    }
  }

  /** Validate an international delivery destination, or null for a local request. */
  private parseShipping(
    input: Record<string, unknown> | null | undefined,
  ): SewRequestShipping | null {
    if (!input) return null

    const country = String(input.country ?? '').trim()

    if (!country || country.length > 80) {
      throw new RequestException('shipping.country must name the destination country', 422)
    }

    return { international: input.international !== false, country }
  }

  /** The Style Day style a request orders, or null for a regular request. */
  private async styleEventOffer(
    input: Record<string, unknown> | null | undefined,
    tailorProfileId: string,
  ): Promise<StyleEventStyle | null> {
    if (!input) return null

    if (!input.eventId || !input.styleId) {
      throw new RequestException('styleEvent needs an eventId and a styleId', 422)
    }

    return StyleEventStyle.forOrder(String(input.eventId), String(input.styleId), tailorProfileId)
  }

  private async assertDesignVisible(reference: DesignReference): Promise<void> {
    if (!reference.designId) return

    const design = await Design.query().where({ id: reference.designId }).first()

    if (!design) throw new RequestException('The referenced design no longer exists', 422)
  }

  private parseBudget(input: Record<string, unknown>): { kind: string; amount: number | null } {
    const kind = String(input.kind ?? '')

    if (kind !== 'fixed' && kind !== 'open') {
      throw new RequestException('budget.kind must be "fixed" or "open"', 422)
    }

    if (kind === 'fixed' && (input.amount == null || !Number.isFinite(Number(input.amount)))) {
      throw new RequestException('A fixed budget requires an amount', 422)
    }

    return { kind, amount: input.amount != null ? Math.trunc(Number(input.amount)) : null }
  }

  private async loadOwnedProfile(
    profileId: unknown,
    clientId: string,
  ): Promise<Measurement | null> {
    if (!profileId) return null

    const profile = await Measurement.query()
      .where({ id: String(profileId), userId: clientId })
      .first()

    if (!profile) throw new RequestException('Measurement profile not found', 422)

    return profile
  }

  /** The client's own delivery address id, or null when none was chosen. */
  private async ownedAddressId(addressId: unknown, clientId: string): Promise<string | null> {
    if (!addressId) return null

    const address = await Address.query()
      .where({ id: String(addressId), userId: clientId })
      .first()

    if (!address) throw new RequestException('Delivery address not found', 422)

    return address.id
  }
}

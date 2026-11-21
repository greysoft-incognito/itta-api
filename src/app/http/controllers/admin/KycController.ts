import AdminKycCollection from 'src/app/http/resources/AdminKycCollection'
import AdminKycDetailResource from 'src/app/http/resources/AdminKycDetailResource'
import { BaseController } from '@controllers/BaseController'
import { RequestException } from '@arkstack/common'
import { ClientProfile } from '@app/models/ClientProfile'
import { KycProfile } from '@app/models/KycProfile'
import { KycProviderManager, type KycProviderName } from 'src/app/support/kyc'
import { KycVerification } from '@app/models/KycVerification'
import { SellerProfile } from '@app/models/SellerProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'
import { perPage } from '@arkstack/common'
import { recordAdminAction } from '@app/support/admin-audit'
import { kycPeople, kycRecordsOfUser } from 'src/app/support/kyc/admin-people'

const PROFILE_MODELS = { client: ClientProfile, tailor: TailorProfile, seller: SellerProfile }

/**
 * Admin/KycController
 *
 * KYC review queue: list submissions (filter by status), inspect one, and
 * approve/reject — the operator decision behind the demo/auto verifier (active
 * when `KYC_AUTO_VERIFY=false` routes submissions to `pending`). Operators can
 * also set a profile's tier directly. Gated by `kyc.review`, host-gated, audited.
 */
export default class AdminKycController extends BaseController {
  /** Submissions, newest first; `?status=pending|verified|rejected|unverified`. */
  async index() {
    const paginator = await KycProfile.query()
      .when(this.query.status, (q) => q.where({ status: String(this.query.status) }))
      .orderBy([{ submittedAt: 'desc' }, { id: 'desc' }])
      .paginate(perPage(this.query))

    return new AdminKycCollection(paginator).additional({
      status: 'success',
      message: 'OK',
      code: 200,
    })
  }

  /**
   * The queue by person: one row per user, with how many records they hold and
   * how many await review. `?status=` keeps people holding a record in it.
   */
  async people() {
    const page = Math.max(1, Number(this.query.page ?? 1) || 1)
    const size = Math.min(100, Math.max(1, Number(this.query.perPage ?? 25) || 25))
    const { people, total } = await kycPeople(
      this.query.status ? String(this.query.status) : null,
      page,
      size,
    )

    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: people,
      meta: {
        total,
        perPage: size,
        currentPage: page,
        lastPage: Math.max(1, Math.ceil(total / size)),
      },
    }
  }

  /** Full submission detail (includes the PII the operator reviews). */
  async show() {
    return this.respond(await this.resolve(), 'OK')
  }

  /** Approve to a tier (defaults to the level the submission reached). */
  async approve() {
    const kyc = await this.resolvePending()
    const data = await this.validate({ tier: ['nullable', 'integer', 'in:1,2'] })
    const tier = data.tier != null ? Number(data.tier) : kyc.bvn ? 2 : 1

    await kyc
      .fill({
        tier: tier as never,
        status: 'verified',
        ninStatus: 'verified',
        verifiedAt: new Date().toISOString(),
        rejectionReason: null,
      })
      .save()
    await recordAdminAction(this.ctx, {
      action: 'kyc.approve',
      targetType: 'KycProfile',
      targetId: kyc.id,
      meta: { tier },
    })

    return this.respond(kyc, 'KYC approved')
  }

  /** Reject the submission with a reason (prior verified tier is left intact). */
  async reject() {
    const kyc = await this.resolvePending()
    const { reason } = await this.validate({ reason: ['required', 'string', 'max:500'] })

    await kyc.fill({ status: 'rejected', rejectionReason: String(reason), verifiedAt: null }).save()
    await recordAdminAction(this.ctx, {
      action: 'kyc.reject',
      targetType: 'KycProfile',
      targetId: kyc.id,
      meta: { reason },
    })

    return this.respond(kyc, 'KYC rejected')
  }

  /**
   * PUT /admin/users/:user/kyc — set the KYC tier of one of a user's profiles
   * without a provider review. Tier 0 clears the verification.
   */
  async setTier() {
    const user = await User.query().findOrFail(String(this.params.user))
    const data = await this.validate({
      role: ['required', 'in:client,tailor,seller'],
      tier: ['required', 'integer', 'in:0,1,2'],
    })

    const role = String(data.role) as keyof typeof PROFILE_MODELS
    const profile = await PROFILE_MODELS[role].query().where({ userId: user.id }).first()

    if (!profile) throw new RequestException(`This user has no ${role} profile`, 422)

    const tier = Number(data.tier) as 0 | 1 | 2
    const kyc = (await profile.kyc().first()) ?? profile.kyc().make()
    const now = new Date().toISOString()

    await kyc
      .fill(
        tier === 0
          ? { tier, status: 'unverified', ninStatus: null, verifiedAt: null, rejectionReason: null }
          : {
              tier,
              status: 'verified',
              ninStatus: 'verified',
              submittedAt: kyc.submittedAt ?? now,
              verifiedAt: now,
              rejectionReason: null,
            },
      )
      .save()

    await recordAdminAction(this.ctx, {
      action: 'kyc.set_tier',
      targetType: 'KycProfile',
      targetId: kyc.id,
      meta: { userId: user.id, role, tier },
    })

    return this.respond(kyc, 'KYC level updated')
  }

  private async respond(kyc: KycProfile, message: string) {
    const userId = await this.ownerUserId(kyc)

    kyc.setAttribute('sessions', userId ? await this.sessions(userId) : [])
    kyc.setAttribute('records', userId ? await this.records(userId) : [])
    kyc.setAttribute('media', userId ? await this.media(userId) : {})

    return new AdminKycDetailResource(kyc).additional({
      status: 'success',
      message,
      code: 200,
    })
  }

  /**
   * The owner's verification sessions, newest first, each with a link to it at the
   * provider (where the review and its media live). Identity is person-level, so
   * this includes sessions started from the person's other profiles.
   */
  private async sessions(userId: string) {
    const rows = (
      await KycVerification.query().where({ userId }).orderBy({ createdAt: 'desc' }).get()
    ).all()

    return rows.map((row) => ({
      id: row.id,
      step: row.step,
      status: row.status,
      provider: row.provider,
      providerSessionId: row.providerSessionId,
      reason: (row.decision as { reason?: string } | null)?.reason ?? null,
      createdAt: row.createdAt,
      decidedAt: row.decidedAt ?? null,
      providerUrl: KycProviderManager.resolve(row.provider as KycProviderName).sessionUrl(
        row.providerSessionId,
      ),
    }))
  }

  /**
   * The images behind the person's verification, as links valid now: the selfie and
   * document sides from their latest identity session (an approved one if any), and
   * the proof of address from the latest address session. Provider links expire, so
   * they're fetched on each view, never stored.
   */
  private async media(userId: string) {
    const sessions = (
      await KycVerification.query().where({ userId }).orderBy({ createdAt: 'desc' }).get()
    ).all()
    const pick = (step: string) =>
      sessions.find((s) => s.step === step && s.status === 'approved') ??
      sessions.find((s) => s.step === step)
    const assetsOf = async (session: KycVerification | undefined) =>
      session
        ? await KycProviderManager.resolve(session.provider as KycProviderName).sessionAssets(
            session.providerSessionId,
          )
        : {}

    const [identity, address] = await Promise.all([
      assetsOf(pick('identity')),
      assetsOf(pick('address')),
    ])

    return {
      selfie: identity.selfie ?? null,
      documentFront: identity.document_front ?? null,
      documentBack: identity.document_back ?? null,
      proofOfAddress: address.proof_of_address ?? null,
    }
  }

  /** The user who owns the record's profile, or null when the profile is gone. */
  private async ownerUserId(kyc: KycProfile): Promise<string | null> {
    const model = { ClientProfile, TailorProfile, SellerProfile }[String(kyc.ownerType)]
    const owner = model ? await model.query().where({ id: kyc.ownerId }).first() : null

    return owner?.userId ?? null
  }

  /** All of the person's KYC records (one per profile), to switch between on the page. */
  private async records(userId: string) {
    const ROLE: Record<string, string> = {
      ClientProfile: 'client',
      TailorProfile: 'tailor',
      SellerProfile: 'seller',
    }

    return (await kycRecordsOfUser(userId)).map((row) => ({
      id: row.id,
      role: ROLE[row.owner_type] ?? row.owner_type,
      tier: Number(row.tier),
      status: row.status,
      submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString() : null,
      verifiedAt: row.verified_at ? new Date(row.verified_at).toISOString() : null,
    }))
  }

  /** A submission awaiting review: approving or rejecting anything else is refused. */
  private async resolvePending(): Promise<KycProfile> {
    const kyc = await this.resolve()

    if (kyc.status !== 'pending') {
      throw new RequestException('This submission isn’t awaiting review.', 409)
    }

    return kyc
  }

  private resolve(): Promise<KycProfile> {
    return KycProfile.query().findOrFail(String(this.params.kyc))
  }
}

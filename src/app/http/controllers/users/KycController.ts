import {
  CreateKycSessionInput,
  KycProviderManager,
  KycProviderName,
  KycVerificationStep,
  personVerifiedIdentity,
} from 'src/app/support/kyc'
import { KycProfile, KycStatus, KycTier } from '@app/models/KycProfile'

import { BaseController } from '@controllers/BaseController'
import { ClientProfile } from '@app/models/ClientProfile'
import { KycProviderException } from 'src/app/support/kyc'
import { KycVerification } from '@app/models/KycVerification'
import { RequestException } from '@arkstack/common'
import { SellerProfile } from '@app/models/SellerProfile'
import { TailorProfile } from '@app/models/TailorProfile'
import { User } from '@app/models/User'
import { applyKycDecision } from 'src/app/support/kyc/apply'

type Profile = ClientProfile | TailorProfile | SellerProfile

const STEPS: KycVerificationStep[] = ['identity', 'address']

interface AccountKyc {
  tier: KycTier
  status: KycStatus
  submittedAt: string | null
  verifiedAt: string | null
  rejectionReason: string | null
  bvn: string | null
  businessAddress: string | null
  /** What was verified, shown back to the person (their own PII). */
  legalName: string | null
  dateOfBirth: string | null
  address: { line1: string | null; city: string | null; state: string | null } | null
}

/**
 * KycController
 *
 * Provider-driven identity verification (Arkyc, or the built-in `local` demo
 * provider). A session per step drives the person's tier: `identity` → Tier 1
 * (person-level, §8.w), `address` → Tier 2 (profile-specific). Replaces the old
 * synchronous NIN/BVN form; the widget runs client-side, we create/reconcile the
 * session and receive the provider's webhook.
 */
export default class KycController extends BaseController {
  /** GET /me/kyc — tier/status for the active profile plus per-step session state. */
  async show() {
    const user = this.user()
    const verifications = await this.reconcileUnsettled(await this.userVerifications(user.id), user)
    const profile = await this.profile()

    return {
      status: 'success',
      message: 'OK',
      code: 200,
      data: {
        ...(await this.personKycView(profile)),
        provider: KycProviderManager.defaultProvider(),
        steps: this.stepViews(verifications),
      },
    }
  }

  /** POST /me/kyc/sessions — open (or reuse) a verification session for a step. */
  async createSession() {
    const user = this.user()
    const form = await this.validate({
      step: ['required', 'string', `in:${STEPS.join(',')}`],
      refresh: ['nullable', 'boolean'],
    })
    const step = form.step as KycVerificationStep

    if (step === 'address' && (await this.personKycView(await this.profile())).tier < 1) {
      throw new RequestException('Verify your identity before your address.', 422)
    }

    const provider = this.providerForStep(step)
    const callback = this.callbackUrl(step)

    const existing = KycVerification.latestReusable(await this.stepVerifications(user.id, step))

    if (existing) {
      // Reuse the open session as-is. We never decide expiry ourselves — only
      // Arkyc does. An explicit `refresh` forces a new session: the widget asks
      // for one when Arkyc rejects the current client token (expired, or already
      // claimed by another browser/device — v2 tokens are single-use).
      if (Boolean(form.refresh) && existing.isOpen()) {
        const fresh = await this.recreateSession(existing, callback)

        return this.sessionResponse(fresh, { code: 201, message: 'Verification session refreshed' })
      }
      // A submitted session must never be thrown away: its verdict is still coming.
      RequestException.abortIf(
        Boolean(form.refresh) && existing.status === 'in_review',
        'This verification is already under review.',
        409,
      )

      return this.sessionResponse(existing, {
        code: 200,
        message: 'Verification session already exists',
      })
    }

    this.assertUnderAttemptCap(await this.stepVerifications(user.id, step))

    const session = await KycProviderManager.resolve(provider).createSession({
      callback,
      step,
      vendorData: user.id,
    })
    const verification = await KycVerification.query().create(
      KycVerification.providerSessionPayload({
        userId: user.id,
        step,
        vendorData: user.id,
        callback,
        session,
        activeProfileId: this.activeProfileId(),
      }),
    )

    return this.sessionResponse(verification, {
      code: 201,
      message: 'Verification session created',
    })
  }

  /** PUT /me/kyc/sessions/:session — reconcile the provider's decision for a session. */
  async reconcile() {
    const user = this.user()
    const verification = await KycVerification.query()
      .where({ userId: user.id, providerSessionId: String(this.params.session ?? '') })
      .first()

    RequestException.assertFound(verification, 'KYC session not found', 404)

    let decision

    try {
      decision = await KycProviderManager.resolve(
        verification!.provider as KycProviderName,
      ).getSessionDecision(verification!.providerSessionId)
    } catch (error) {
      if (this.isSessionExpired(error)) {
        // The provider session lapsed — drop it and hand back a fresh one so
        // the widget can be reopened.
        const fresh = await this.recreateSession(
          verification!,
          this.callbackUrl(verification!.step),
        )

        return this.sessionResponse(fresh, { code: 201, message: 'Verification session refreshed' })
      }
      throw error
    }

    await KycVerification.query()
      .where({ id: verification!.id })
      .update(KycVerification.decisionUpdatePayload(verification!, decision))
    const updated = await KycVerification.query().where({ id: verification!.id }).firstOrFail()

    await applyKycDecision(user, updated, decision.pii)

    return this.sessionResponse(updated, { code: 200, message: 'Verification session updated' })
  }

  // ── session helpers ────────────────────────────────────────────────────────

  /**
   * Replace an expired (or force-refreshed) session: open a NEW provider session,
   * then delete the stale verification and persist a fresh one. Delete-and-create
   * (not update-in-place) keeps an expired token from lingering and means an
   * expired session never counts as a spent attempt against the per-step cap.
   * The new session is opened before the old row is removed, so a provider failure
   * leaves the existing row intact; the replaced provider session is then cancelled
   * so it can't keep taking captures.
   */
  private async recreateSession(verification: KycVerification, callback: string) {
    const vendorData = verification.vendorData ?? this.user().id
    const provider = KycProviderManager.resolve(verification.provider as KycProviderName)
    const session = await provider.createSession({
      callback,
      step: verification.step,
      vendorData,
    })

    await KycVerification.query().where({ id: verification.id }).delete()
    await provider.cancelSession(verification.providerSessionId)

    return KycVerification.query().create(
      KycVerification.providerSessionPayload({
        userId: verification.userId,
        step: verification.step,
        vendorData,
        callback,
        session,
        activeProfileId:
          (verification.metadata?.activeProfileId as string | undefined) ?? this.activeProfileId(),
      }),
    )
  }

  /**
   * Re-poll unsettled provider sessions (mid-flow or under review) on a status read,
   * so a decision — or an expiry — reconciles even when a webhook is missed. Throttled
   * per verification; skips the local provider (which reconciles via explicit PUT).
   */
  private async reconcileUnsettled(
    verifications: KycVerification[],
    user: User,
  ): Promise<KycVerification[]> {
    const pending = verifications.filter(
      (v) =>
        (v.isOpen() || v.status === 'in_review') &&
        !v.isLocalProvider() &&
        Boolean(v.providerSessionId) &&
        this.shouldPoll(v),
    )

    if (!pending.length || !config('kyc.reconcile_on_read', true)) return verifications

    let changed = false

    for (const verification of pending) {
      try {
        const decision = await KycProviderManager.resolve(
          verification.provider as KycProviderName,
        ).getSessionDecision(verification.providerSessionId)
        const payload = KycVerification.decisionUpdatePayload(verification, decision)

        await KycVerification.query()
          .where({ id: verification.id })
          .update({
            ...payload,
            metadata: { ...payload.metadata, lastReviewPollAt: new Date().toISOString() },
          })
        const updated = await KycVerification.query().where({ id: verification.id }).firstOrFail()

        if (updated.status !== verification.status) changed = true
        await applyKycDecision(user, updated, decision.pii)
      } catch {
        // A status read must not fail because the provider is unreachable; the
        // webhook (or a later read) settles it. Still honour the cooldown.
        await KycVerification.query()
          .where({ id: verification.id })
          .update({
            metadata: {
              ...(verification.metadata ?? {}),
              lastReviewPollAt: new Date().toISOString(),
            },
          })
      }
    }

    return changed ? this.userVerifications(user.id) : verifications
  }

  private shouldPoll(verification: KycVerification): boolean {
    const last = String(verification.metadata?.lastReviewPollAt ?? '')
    const lastTime = last ? new Date(last).getTime() : 0
    const cooldown = config('kyc.review_poll_seconds', 5) * 1_000

    return !lastTime || Date.now() - lastTime >= cooldown
  }

  private assertUnderAttemptCap(verifications: KycVerification[]): void {
    const cap = config('kyc.max_attempts_per_step', 3)

    RequestException.abortIf(
      verifications.filter((v) => v.countsAsAttempt()).length >= cap,
      'This verification needs support review before another attempt can be started.',
      423,
    )
  }

  private stepViews(verifications: KycVerification[]) {
    return STEPS.reduce(
      (acc, step) => {
        const latest = verifications
          .filter((v) => v.step === step)
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0]

        acc[step] = latest ? this.sessionView(latest) : null

        return acc
      },
      {} as Record<KycVerificationStep, ReturnType<KycController['sessionView']> | null>,
    )
  }

  private sessionView(verification: KycVerification) {
    const retryable = ['declined', 'abandoned', 'expired', 'failed'].includes(verification.status)

    return {
      id: verification.id,
      step: verification.step,
      provider: verification.provider,
      status: verification.status,
      sessionId: verification.providerSessionId,
      sessionToken: verification.sessionToken,
      verificationUrl: verification.verificationUrl,
      canRetry: retryable,
      processing: verification.isAwaitingDecision(),
      reason: (verification.decision as { reason?: string } | null)?.reason ?? null,
      submittedAt: verification.submittedAt,
      decidedAt: verification.decidedAt,
      createdAt: verification.createdAt,
    }
  }

  private sessionResponse(verification: KycVerification, meta: { code: number; message: string }) {
    // Set the HTTP status explicitly: a POST otherwise defaults to 201, but a
    // reused session must answer 200.
    return this.ctx.res.status(meta.code).json({
      status: 'success',
      message: meta.message,
      code: meta.code,
      data: this.sessionView(verification),
    })
  }

  private async userVerifications(userId: string) {
    return (await KycVerification.query().where({ userId }).get()).all()
  }

  private async stepVerifications(userId: string, step: KycVerificationStep) {
    return (await KycVerification.query().where({ userId, step }).get()).all()
  }

  private providerForStep(step: KycVerificationStep): KycProviderName {
    return config(`kyc.${step}.provider`, KycProviderManager.defaultProvider())
  }

  private callbackUrl(step: CreateKycSessionInput['step']) {
    const frontendUrl = String(config('app.frontend_url', config('app.url'))).replace(/\/$/, '')

    return `${frontendUrl}/settings/kyc/${step}`
  }

  private isSessionExpired(error: unknown): boolean {
    return error instanceof KycProviderException && error.code === 'session_expired'
  }

  // ── tier view (person-level identity, §8.w) ──────────────────────────────────

  /**
   * The active profile's KYC view, with the person's Tier-1 identity carried in
   * (§8.w). Tier-2 extras (BVN, business address) stay whatever THIS profile has.
   */
  private async personKycView(profile: Profile): Promise<AccountKyc> {
    const own = await profile.kyc().first()

    if (own && own.tier >= 1) return this.view(own)

    const identity = await personVerifiedIdentity(this.user())

    if (!identity) return this.view(own)

    return {
      tier: 1,
      status: 'verified',
      submittedAt: own?.submittedAt ?? identity.submittedAt ?? identity.verifiedAt ?? null,
      verifiedAt: identity.verifiedAt ?? null,
      rejectionReason: null,
      bvn: own?.bvn ?? null,
      businessAddress: own?.businessAddress ?? null,
      // Identity carries over from the profile that verified it; address stays per profile.
      legalName: identity.legalName ?? null,
      dateOfBirth: identity.dateOfBirth ?? null,
      address: own ? addressOf(own) : null,
    }
  }

  private view(kyc: KycProfile | null): AccountKyc {
    if (!kyc) {
      return {
        tier: 0,
        status: 'unverified',
        submittedAt: null,
        verifiedAt: null,
        rejectionReason: null,
        bvn: null,
        businessAddress: null,
        legalName: null,
        dateOfBirth: null,
        address: null,
      }
    }

    return {
      tier: kyc.tier,
      status: kyc.status,
      submittedAt: kyc.submittedAt ?? null,
      verifiedAt: kyc.verifiedAt ?? null,
      rejectionReason: kyc.rejectionReason ?? null,
      bvn: kyc.bvn ?? null,
      businessAddress: kyc.businessAddress ?? null,
      legalName: kyc.legalName ?? null,
      dateOfBirth: kyc.dateOfBirth ?? null,
      address: addressOf(kyc),
    }
  }

  private async profile(): Promise<Profile> {
    const profile = (await this.user().profile().first()) as Profile | null

    if (!profile)
      throw new RequestException('Set up your profile before verifying your identity.', 422)

    return profile
  }

  private user(): User {
    return this.ctx.req.user!
  }
}

/** A profile's verified address, or null when none was recorded. */
function addressOf(kyc: KycProfile): AccountKyc['address'] {
  const line1 = kyc.addressLine1 ?? kyc.businessAddress ?? null

  if (!line1 && !kyc.city && !kyc.state) return null

  return { line1, city: kyc.city ?? null, state: kyc.state ?? null }
}

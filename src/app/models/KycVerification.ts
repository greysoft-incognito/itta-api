import {
  KycSession,
  KycSessionDecision,
  KycVerificationStep,
  KycWebhookEvent,
  canTransitionKycStatus,
  normalizeKycStatus,
} from 'src/app/support/kyc'

import { Model } from 'arkormx'
import { User } from './User'
import type { KycVerificationStatus } from 'src/app/support/kyc'

const REUSABLE_STATUSES: KycVerificationStatus[] = [
  'not_started',
  'in_progress',
  'in_review',
  'approved',
]
// A session the person can still (re)open in the widget; only these may be refreshed.
const OPEN_STATUSES: KycVerificationStatus[] = ['not_started', 'in_progress']
const SUBMITTED_STATUSES: KycVerificationStatus[] = ['approved', 'declined', 'in_review']
const DECIDED_STATUSES: KycVerificationStatus[] = ['approved', 'declined']
/** Provider statuses meaning the capture is done and a decision is being made. */
const AWAITING_DECISION_STATUSES = ['processing', 'liveness_submitted']

type ProviderSessionAttributesInput = {
  userId: string
  step: KycVerificationStep
  vendorData: string
  callback: string
  session: KycSession
  activeProfileId?: string | null
}

/**
 * A provider-driven KYC verification session, owned by a USER. One row per attempt;
 * the latest reusable row for a step is refreshed rather than duplicated.
 */
export class KycVerification extends Model {
  protected static table = 'kyc_verifications'

  declare id: string
  declare userId: string
  declare step: KycVerificationStep
  declare provider: string
  declare providerSessionId: string
  declare sessionToken: string | null
  declare verificationUrl: string | null
  declare vendorData: string | null
  declare status: KycVerificationStatus
  declare decision: Record<string, any> | null
  declare metadata: Record<string, any> | null
  declare submittedAt: Date | null
  declare decidedAt: Date | null
  declare createdAt: Date
  declare updatedAt: Date

  protected static columns = {
    userId: 'user_id',
    providerSessionId: 'provider_session_id',
    sessionToken: 'session_token',
    verificationUrl: 'verification_url',
    vendorData: 'vendor_data',
    submittedAt: 'submitted_at',
    decidedAt: 'decided_at',
  }

  protected override casts = {
    decision: 'json',
    metadata: 'json',
  } as const

  user() {
    return this.belongsTo(User, 'userId', 'id')
  }

  isReusable() {
    return REUSABLE_STATUSES.includes(this.status)
  }

  isLocalProvider() {
    return this.provider === 'local'
  }

  /**
   * The person finished the capture and the provider is deciding (OCR, liveness,
   * face match). Still `in_progress` here, but nothing is left for them to do.
   */
  isAwaitingDecision() {
    if (this.status !== 'in_progress') return false

    const metadata = (this.metadata ?? {}) as { providerStatus?: string; webhookEvent?: string }

    return (
      AWAITING_DECISION_STATUSES.includes(String(metadata.providerStatus ?? '')) ||
      metadata.webhookEvent === 'verification.processing'
    )
  }

  /** Still open in the widget (not yet submitted for a verdict). */
  isOpen() {
    return OPEN_STATUSES.includes(this.status)
  }

  /**
   * Whether this session spends one of the per-step attempts. Only a verdict against
   * the person does; sessions that expired, were abandoned or replaced never count.
   */
  countsAsAttempt() {
    return this.status === 'declined'
  }

  static latestReusable(verifications: KycVerification[]) {
    return (
      verifications
        .filter((verification) => verification.isReusable())
        .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())[0] ?? null
    )
  }

  static providerSessionPayload(input: ProviderSessionAttributesInput) {
    return {
      userId: input.userId,
      step: input.step,
      provider: input.session.provider,
      providerSessionId: input.session.providerSessionId,
      sessionToken: input.session.sessionToken,
      verificationUrl: input.session.verificationUrl,
      vendorData: input.vendorData,
      status: normalizeKycStatus(input.session.status),
      metadata: {
        callback: input.callback,
        initialStatus: input.session.status,
        activeProfileId: input.activeProfileId ?? null,
        ...(input.session.metadata ?? {}),
      },
    }
  }

  /**
   * The row update for a polled provider decision. The lifecycle only moves forward
   * (see {@link canTransitionKycStatus}), so a stale read never undoes a verdict.
   */
  static decisionUpdatePayload(
    verification: KycVerification,
    decision: KycSessionDecision,
    now = new Date(),
  ) {
    const status = KycVerification.nextStatus(verification, decision.status)

    return {
      ...KycVerification.statusTimestamps(verification, status, now),
      status,
      decision: status === decision.status ? decision.decision : verification.decision,
      metadata: {
        ...(verification.metadata ?? {}),
        ...(decision.metadata ?? {}),
        decisionPolledAt: now.toISOString(),
      },
    }
  }

  /** The row update for a verified provider webhook (same forward-only rule). */
  static webhookUpdatePayload(
    verification: KycVerification,
    event: KycWebhookEvent,
    now = new Date(),
  ) {
    const status = KycVerification.nextStatus(verification, event.status)
    const applied = status === event.status

    return {
      ...KycVerification.statusTimestamps(verification, status, now),
      status,
      decision: applied ? event.payload : verification.decision,
      vendorData: event.userReference ?? verification.vendorData,
      metadata: {
        ...(verification.metadata ?? {}),
        assets: event.assets ?? verification.metadata?.assets ?? null,
        webhookEvent: event.event,
        webhookStatus: event.status,
        // A late/out-of-order delivery is recorded but never rolls the session back.
        ...(applied ? {} : { webhookIgnoredAt: now.toISOString() }),
        receivedAt: now.toISOString(),
      },
    }
  }

  private static nextStatus(
    verification: KycVerification,
    candidate: KycVerificationStatus,
  ): KycVerificationStatus {
    const next = normalizeKycStatus(candidate)

    return canTransitionKycStatus(verification.status, next) ? next : verification.status
  }

  private static statusTimestamps(
    verification: KycVerification,
    status: KycVerificationStatus,
    now: Date,
  ) {
    return {
      submittedAt: SUBMITTED_STATUSES.includes(status)
        ? (verification.submittedAt ?? now)
        : verification.submittedAt,
      decidedAt: DECIDED_STATUSES.includes(status)
        ? (verification.decidedAt ?? now)
        : verification.decidedAt,
    }
  }
}

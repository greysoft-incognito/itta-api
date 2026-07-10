import { KycSession, KycSessionDecision, KycVerificationStep } from 'src/app/support/kyc'

import { Model } from 'arkormx'
import { User } from './User'
import { normalizeKycStatus } from 'src/app/support/kyc'
import type { KycVerificationStatus } from 'src/app/support/kyc'

const REUSABLE_STATUSES: KycVerificationStatus[] = ['not_started', 'in_progress', 'in_review', 'approved']
const SUBMITTED_STATUSES: KycVerificationStatus[] = ['approved', 'declined', 'in_review']
const DECIDED_STATUSES: KycVerificationStatus[] = ['approved', 'declined']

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

    user () {
        return this.belongsTo(User, 'userId', 'id')
    }

    isReusable () {
        return REUSABLE_STATUSES.includes(this.status)
    }

    isLocalProvider () {
        return this.provider === 'local'
    }

    hasExpiredProviderSession (now = Date.now()) {
        const expiresAt = this.metadata?.expiresAt
        if (!expiresAt) return false
        const expiresAtTime = new Date(String(expiresAt)).getTime()
        if (!Number.isFinite(expiresAtTime)) return false

        return expiresAtTime <= now
    }

    canRefreshProviderSession () {
        if (this.isLocalProvider()) return false
        if (['not_started', 'in_progress'].includes(this.status)) return true

        return this.status === 'in_review' && !this.submittedAt
    }

    static latestReusable (verifications: KycVerification[]) {
        return verifications
            .filter(verification => verification.isReusable())
            .sort((left, right) => right.createdAt.getTime() - left.createdAt.getTime())[0] ?? null
    }

    static providerSessionPayload (input: ProviderSessionAttributesInput) {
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

    static statusFromDecision (verification: KycVerification, decision: KycSessionDecision) {
        const status = normalizeKycStatus({ status: decision.status, ...decision.decision })

        // A concluded provider session that has already been submitted stays in review
        // rather than flipping back to "expired" on a late poll.
        return status === 'expired' && Boolean(verification.submittedAt) ? 'in_review' : status
    }

    static decisionUpdatePayload (verification: KycVerification, decision: KycSessionDecision, now = new Date()) {
        const status = KycVerification.statusFromDecision(verification, decision)

        return {
            status,
            decision: decision.decision,
            submittedAt: SUBMITTED_STATUSES.includes(status) ? (verification.submittedAt ?? now) : verification.submittedAt,
            decidedAt: DECIDED_STATUSES.includes(status) ? now : verification.decidedAt,
            metadata: {
                ...(verification.metadata ?? {}),
                ...(decision.metadata ?? {}),
                completedFromClientAt: now.toISOString(),
            },
        }
    }

    static refreshPayload (verification: KycVerification, session: KycSession, callback: string, now = new Date()) {
        return {
            provider: session.provider,
            providerSessionId: session.providerSessionId,
            sessionToken: session.sessionToken,
            verificationUrl: session.verificationUrl,
            status: normalizeKycStatus(session.status),
            decision: null,
            submittedAt: null,
            decidedAt: null,
            metadata: {
                ...(verification.metadata ?? {}),
                callback,
                refreshedFromSessionId: verification.providerSessionId,
                refreshedAt: now.toISOString(),
                initialStatus: session.status,
                ...(session.metadata ?? {}),
            },
        }
    }
}

/**
 * KYC session status normalization (ported from Roseed). Providers report a zoo of
 * status/decision spellings; this collapses them to Itta's canonical lifecycle.
 */
export type KycVerificationStatus =
  | 'not_started'
  | 'in_progress'
  | 'in_review'
  | 'approved'
  | 'declined'
  | 'abandoned'
  | 'expired'
  | 'failed'

const approvedStatuses = ['approved', 'success', 'successful', 'completed', 'complete']
const declinedStatuses = ['declined', 'rejected', 'denied']
// Only a session awaiting a verdict is "in review". Arkyc's `*_submitted` statuses
// mean the person is still mid-flow (one capture stage done), not under review.
const reviewStatuses = [
  'in_review',
  'review',
  'manual_review',
  'pending_review',
  'requires_review',
  'review_required',
  'submitted',
  'under_review',
]
const inProgressStatuses = [
  'address_submitted',
  'awaiting_user',
  'document_submitted',
  'in_progress',
  'liveness_submitted',
  'not_finished',
  'pending',
  'processing',
  'resubmitted',
  'started',
]

export function normalizeKycStatus(status: unknown): KycVerificationStatus {
  const normalized = normalizeStatusValue(status)

  if (approvedStatuses.includes(normalized)) return 'approved'

  if (declinedStatuses.includes(normalized)) return 'declined'

  if (reviewStatuses.includes(normalized)) return 'in_review'

  if (inProgressStatuses.includes(normalized)) return 'in_progress'

  if (['not_started'].includes(normalized)) return 'not_started'

  if (['abandoned', 'cancelled', 'canceled'].includes(normalized)) return 'abandoned'

  if (['expired', 'kyc_expired'].includes(normalized)) return 'expired'

  return 'failed'
}

function normalizeStatusValue(status: unknown): string {
  if (typeof status === 'object' && status !== null) {
    const payload = status as Record<string, unknown>

    // A concluded review verdict is authoritative: providers can leave
    // `auto_decision` at "requires_review" even after a human reviewer sets
    // `final_decision`, so a decided `final_decision` must win.
    const finalVerdict = [payload.final_decision, payload.finalDecision]
      .map((value) => normalizeStatusValue(value))
      .find(
        (candidate) => approvedStatuses.includes(candidate) || declinedStatuses.includes(candidate),
      )

    if (finalVerdict) return finalVerdict

    const candidates = [
      payload.status,
      payload.decision,
      payload.result,
      payload.verification_status,
      payload.verificationStatus,
      payload.final_decision,
      payload.finalDecision,
      payload.auto_decision,
      payload.autoDecision,
      payload.decision_status,
      payload.decisionStatus,
    ]
      .map(normalizeStatusValue)
      .filter(Boolean)

    return (
      candidates.find((candidate) => reviewStatuses.includes(candidate)) ??
      candidates.find((candidate) => approvedStatuses.includes(candidate)) ??
      candidates.find((candidate) => declinedStatuses.includes(candidate)) ??
      candidates.find((candidate) => inProgressStatuses.includes(candidate)) ??
      candidates[0] ??
      ''
    )
  }

  return String(status ?? '')
    .trim()
    .toLowerCase()
    .replace(/[\s-]+/g, '_')
}

/** Statuses a session never leaves: a verdict, or a session that ended without one. */
export const TERMINAL_KYC_STATUSES: KycVerificationStatus[] = [
  'approved',
  'declined',
  'abandoned',
  'expired',
  'failed',
]

const STATUS_RANK: Record<KycVerificationStatus, number> = {
  not_started: 0,
  in_progress: 1,
  in_review: 2,
  approved: 3,
  declined: 3,
  abandoned: 3,
  expired: 3,
  failed: 3,
}

/**
 * Whether a session may move from `current` to `next`. Provider deliveries can
 * arrive late or out of order (webhook retries, a poll racing a webhook), so the
 * lifecycle only moves forward and a terminal status is final: a stale
 * `verification.processing` must never undo an approval, and a submitted session
 * never slides back to in-progress.
 */
export function canTransitionKycStatus(
  current: KycVerificationStatus,
  next: KycVerificationStatus,
): boolean {
  if (current === next) return true

  if (TERMINAL_KYC_STATUSES.includes(current)) return false

  return STATUS_RANK[next] >= STATUS_RANK[current]
}

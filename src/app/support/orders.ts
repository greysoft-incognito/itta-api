/**
 * Order milestones and scheduling helpers.
 *
 * The canonical ordered set of milestone stages, plus deadline-state and
 * reliability math mirrored from the frontend (`src/utils/deadline.ts`) so the
 * server owns the authoritative numbers.
 */

const DAY_MS = 24 * 60 * 60 * 1000

export interface MilestoneStageSpec {
    stage: string
    label: string
}

export const MILESTONE_STAGES: MilestoneStageSpec[] = [
    { stage: 'request-accepted', label: 'Request accepted' },
    { stage: 'fabric-received', label: 'Fabric received' },
    { stage: 'cutting-started', label: 'Cutting started' },
    { stage: 'sewing-in-progress', label: 'Sewing in progress' },
    { stage: 'delivered', label: 'Delivered' },
    { stage: 'review-rating', label: 'Review & rating' },
]

export const DELIVERED_STAGE = 'delivered'
export const REVIEW_STAGE = 'review-rating'

export function stageIndex (stage: string): number {
    return MILESTONE_STAGES.findIndex(milestone => milestone.stage === stage)
}

export function isMilestoneStage (stage: string): boolean {
    return stageIndex(stage) !== -1
}

/** Human-readable label for a milestone stage (falls back to the raw stage). */
export function milestoneLabel (stage: string): string {
    return MILESTONE_STAGES.find(milestone => milestone.stage === stage)?.label ?? stage
}

/** The stages a creator may advance through (up to and including delivered). */
export const CREATOR_ADVANCEABLE = MILESTONE_STAGES
    .slice(1, stageIndex(DELIVERED_STAGE) + 1)
    .map(milestone => milestone.stage)

export type DeadlineState = 'on-track' | 'due-soon' | 'overdue' | 'met' | 'breached'

function daysUntil (date: string, now: number): number {
    return Math.ceil((new Date(date).getTime() - now) / DAY_MS)
}

export function addDays (date: string, days: number): string {
    return new Date(new Date(date).getTime() + days * DAY_MS).toISOString()
}

/** Auto grace window when a client never set an explicit hard stop. */
export function defaultHardStopDate (startedAt: string, promisedDate: string): string {
    const promisedDays = Math.max(1, Math.round((new Date(promisedDate).getTime() - new Date(startedAt).getTime()) / DAY_MS))
    const buffer = Math.max(7, Math.ceil(promisedDays * 0.25))

    return addDays(promisedDate, buffer)
}

export function deadlineState (finalDeadline: string, deliveredDate: string | null, now: number = Date.now()): DeadlineState {
    if (deliveredDate) {
        return new Date(deliveredDate).getTime() <= new Date(finalDeadline).getTime() ? 'met' : 'breached'
    }
    const left = daysUntil(finalDeadline, now)
    if (left < 0) return 'overdue'
    if (left <= 2) return 'due-soon'

    return 'on-track'
}

/**
 * Reliability delta for one completed order (mirrors frontend thresholds):
 * early +3, on-time +2, late-within-hardstop −1/day (cap −5), breached −15 −2/day,
 * with a −2 nudge for 3+ granted extensions.
 */
export function reliabilityDelta (promisedDate: string, hardStopDate: string, deliveredDate: string, grantedExtensions = 0): number {
    const promised = new Date(promisedDate).getTime()
    const deadline = new Date(hardStopDate).getTime()
    const delivered = new Date(deliveredDate).getTime()

    let base: number
    if (delivered <= promised - DAY_MS) base = 3
    else if (delivered <= promised) base = 2
    else if (delivered <= deadline) base = -Math.min(Math.ceil((delivered - promised) / DAY_MS), 5)
    else base = -15 - 2 * Math.ceil((delivered - deadline) / DAY_MS)

    if (grantedExtensions >= 3) base -= 2

    return base
}

export function clampScore (score: number): number {
    return Math.max(0, Math.min(100, Math.round(score)))
}

/** Creator reliability = 100 baseline plus the sum of per-order deltas, clamped. */
export function reliabilityFromDeltas (deltas: number[]): number {
    return clampScore(100 + deltas.reduce((total, delta) => total + delta, 0))
}

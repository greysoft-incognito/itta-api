/**
 * Gamification domain types — the server-owned mirror of the frontend's
 * `types/domain.ts` gamification block. The engine ([[engine]]) operates on a
 * plain {@link GamificationProfile} object so the rules stay pure and testable.
 */

export type GamificationRole = 'client' | 'tailor'

export type ClientTierKey = 'silver' | 'gold' | 'diamond'
export type TailorTierKey = 'apprentice' | 'tailor' | 'master' | 'couturier' | 'atelier'
export type TierKey = ClientTierKey | TailorTierKey
export type TierTone = 'gold' | 'teal' | 'coral' | 'navy' | 'plum'

/** Maintenance gates a tailor must currently meet to hold a tier (losable). */
export interface TierGates {
    reliability?: number
    rating?: number
    completedOrders?: number
    paidOrders?: number
}

export interface TierDef {
    key: TierKey
    role: GamificationRole
    order: number
    label: string
    xpFloor: number
    gates?: TierGates
    tone: TierTone
}

export type GamificationEventType =
    | 'app-open'
    | 'design-saved'
    | 'marketplace-viewed'
    | 'tailor-viewed'
    | 'tailor-followed'
    | 'measurement-updated'
    | 'measurement-profile-completed'
    | 'profile-completed'
    | 'order-placed'
    | 'order-completed'
    | 'review-left'
    | 'five-star-received'
    | 'request-responded'
    | 'milestone-updated'
    | 'bid-placed'
    | 'review-replied'
    | 'portfolio-published'
    | 'catalog-created'
    | 'referral-signup'
    | 'referral-converted'

export interface GamificationEvent {
    type: GamificationEventType
    key?: string
    meta?: Record<string, string | number | boolean>
    at?: string
}

export interface CoinLedgerEntry {
    id: string
    delta: number
    reason: string
    balanceAfter: number
    createdAt: string
    capped?: boolean
}

export interface XpEvent {
    id: string
    amount: number
    reason: string
    createdAt: string
}

export type QuestCadence = 'daily' | 'weekly' | 'milestone' | 'seasonal'

export interface QuestDef {
    id: string
    role: GamificationRole | 'both'
    cadence: QuestCadence
    title: string
    event: GamificationEventType
    target: number
    coinReward: number
    xpReward?: number
    activeFrom?: string
    activeTo?: string
}

export interface QuestProgress {
    questId: string
    count: number
    completed: boolean
    claimed: boolean
    period: string
    updatedAt: string
}

export interface GamificationStreak {
    current: number
    longest: number
    lastOpenDate: string
    freezes: number
}

export interface GamificationStats {
    completedOrders: number
    paidOrders: number
    reviewsLeft: number
    fiveStarReviews: number
    referralsConverted: number
    reliability: number
    rating: number
}

export type MomentKind = 'tier-up' | 'streak-save' | 'reward-ready' | 'invite-prompt'

export interface MomentPrompt {
    id: string
    kind: MomentKind
    priority: number
    title: string
    body?: string
    ctaLabel?: string
    ctaHref?: string
    meta?: Record<string, string | number | boolean>
    createdAt: string
}

export interface ActiveBoost {
    id: string
    kind: 'sew-post' | 'tailor-listing'
    targetId: string
    startedAt: string
    expiresAt: string
}

export interface GamificationInventory {
    ownedCosmetics: string[]
    activeFrame?: string
    activeFlair?: string
    activeBoosts: ActiveBoost[]
}

export interface GamificationProfile {
    userId: string
    role: GamificationRole
    coins: number
    xp: number
    tierKey: TierKey
    streak: GamificationStreak
    stats: GamificationStats
    questProgress: QuestProgress[]
    claimable: string[]
    coinLedger: CoinLedgerEntry[]
    xpEvents: XpEvent[]
    processedEvents: string[]
    prompts: MomentPrompt[]
    dismissedPromptIds: string[]
    inventory: GamificationInventory
    updatedAt: string
}

export type StoreCategory = 'boost' | 'cosmetic' | 'utility' | 'subscription'

export interface StoreItem {
    id: string
    category: StoreCategory
    name: string
    description: string
    price: number
    /** Icon name from the frontend's central Icon dispatcher. */
    icon: string
    role?: GamificationRole
    available?: boolean
    cosmeticSlot?: 'frame' | 'flair' | 'theme'
}

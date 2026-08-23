import {
  GamificationEventType,
  GamificationRole,
  GamificationStats,
  QuestDef,
  StoreItem,
  TierDef,
} from './types'

/**
 * Gamification configuration — tier ladders, quest catalog, economy constants,
 * demo seed, and coin-store catalog. Ported verbatim from the frontend's
 * `data/gamification-mock.ts` + `data/store-catalog.ts`; the server is now the
 * canonical owner. Data-driven so the economy tunes without engine changes.
 */

// ─── Tier ladders ────────────────────────────────────────────────────────────
// XP floor = monotonic unlock (never lost). Gates = current maintenance
// requirements (tailor tiers are losable — drop below a gate and you fall one).

export const TIER_DEFS: TierDef[] = [
  { key: 'silver', role: 'client', order: 0, label: 'Silver', xpFloor: 0, tone: 'navy' },
  {
    key: 'gold',
    role: 'client',
    order: 1,
    label: 'Gold',
    xpFloor: 300,
    gates: { paidOrders: 2 },
    tone: 'gold',
  },
  {
    key: 'diamond',
    role: 'client',
    order: 2,
    label: 'Diamond',
    xpFloor: 1500,
    gates: { paidOrders: 8 },
    tone: 'teal',
  },

  { key: 'apprentice', role: 'tailor', order: 0, label: 'Apprentice', xpFloor: 0, tone: 'navy' },
  {
    key: 'tailor',
    role: 'tailor',
    order: 1,
    label: 'Tailor',
    xpFloor: 500,
    gates: { reliability: 70, rating: 4.0, completedOrders: 3 },
    tone: 'teal',
  },
  {
    key: 'master',
    role: 'tailor',
    order: 2,
    label: 'Master',
    xpFloor: 2000,
    gates: { reliability: 80, rating: 4.3, completedOrders: 15 },
    tone: 'gold',
  },
  {
    key: 'couturier',
    role: 'tailor',
    order: 3,
    label: 'Couturier',
    xpFloor: 6000,
    gates: { reliability: 88, rating: 4.6, completedOrders: 40 },
    tone: 'coral',
  },
  {
    key: 'atelier',
    role: 'tailor',
    order: 4,
    label: 'Atelier',
    xpFloor: 15000,
    gates: { reliability: 92, rating: 4.7, completedOrders: 100 },
    tone: 'plum',
  },
]

export function tierDefsFor(role: GamificationRole): TierDef[] {
  return TIER_DEFS.filter((t) => t.role === role).sort((a, b) => a.order - b.order)
}

// ─── Quest catalog ───────────────────────────────────────────────────────────
// xpReward is set ONLY for activation milestones that aren't already XP-bearing
// value events (XP_RULES grants XP for order-completed / reviews / referrals
// directly; quests on those events carry xpReward 0 to avoid double-counting).

export const QUEST_DEFS: QuestDef[] = [
  {
    id: 'sw-d-save',
    role: 'client',
    cadence: 'daily',
    title: 'Save a design',
    event: 'design-saved',
    target: 1,
    coinReward: 10,
  },
  {
    id: 'sw-d-browse',
    role: 'client',
    cadence: 'daily',
    title: 'Browse the marketplace',
    event: 'marketplace-viewed',
    target: 1,
    coinReward: 10,
  },
  {
    id: 'sw-d-explore',
    role: 'client',
    cadence: 'daily',
    title: 'Check out a tailor',
    event: 'tailor-viewed',
    target: 1,
    coinReward: 10,
  },
  {
    id: 'sw-w-order',
    role: 'client',
    cadence: 'weekly',
    title: 'Place an order',
    event: 'order-placed',
    target: 1,
    coinReward: 80,
  },
  {
    id: 'sw-w-review',
    role: 'client',
    cadence: 'weekly',
    title: 'Leave a review',
    event: 'review-left',
    target: 1,
    coinReward: 50,
  },
  {
    id: 'sw-w-save5',
    role: 'client',
    cadence: 'weekly',
    title: 'Save 5 designs',
    event: 'design-saved',
    target: 5,
    coinReward: 60,
  },
  {
    id: 'sw-m-measure',
    role: 'client',
    cadence: 'milestone',
    title: 'Complete your measurements',
    event: 'measurement-profile-completed',
    target: 1,
    coinReward: 50,
    xpReward: 30,
  },
  {
    id: 'sw-m-profile',
    role: 'client',
    cadence: 'milestone',
    title: 'Complete your profile',
    event: 'profile-completed',
    target: 1,
    coinReward: 30,
    xpReward: 10,
  },
  {
    id: 'sw-m-first-order',
    role: 'client',
    cadence: 'milestone',
    title: 'Place your first order',
    event: 'order-completed',
    target: 1,
    coinReward: 100,
  },
  {
    id: 'sw-m-follow3',
    role: 'client',
    cadence: 'milestone',
    title: 'Follow 3 tailors',
    event: 'tailor-followed',
    target: 3,
    coinReward: 40,
  },

  {
    id: 'fx-d-respond',
    role: 'tailor',
    cadence: 'daily',
    title: 'Respond to a request',
    event: 'request-responded',
    target: 1,
    coinReward: 15,
  },
  {
    id: 'fx-d-milestone',
    role: 'tailor',
    cadence: 'daily',
    title: 'Update a job milestone',
    event: 'milestone-updated',
    target: 1,
    coinReward: 10,
  },
  {
    id: 'fx-d-bid',
    role: 'tailor',
    cadence: 'daily',
    title: 'Place a bid',
    event: 'bid-placed',
    target: 1,
    coinReward: 10,
  },
  {
    id: 'fx-w-complete',
    role: 'tailor',
    cadence: 'weekly',
    title: 'Complete 3 orders',
    event: 'order-completed',
    target: 3,
    coinReward: 100,
  },
  {
    id: 'fx-w-bids',
    role: 'tailor',
    cadence: 'weekly',
    title: 'Place 3 bids',
    event: 'bid-placed',
    target: 3,
    coinReward: 60,
  },
  {
    id: 'fx-w-reply',
    role: 'tailor',
    cadence: 'weekly',
    title: 'Reply to a review',
    event: 'review-replied',
    target: 1,
    coinReward: 50,
  },
  {
    id: 'fx-w-5star',
    role: 'tailor',
    cadence: 'weekly',
    title: 'Earn a 5★ review',
    event: 'five-star-received',
    target: 1,
    coinReward: 80,
  },
  {
    id: 'fx-m-portfolio',
    role: 'tailor',
    cadence: 'milestone',
    title: 'Publish your portfolio',
    event: 'portfolio-published',
    target: 1,
    coinReward: 60,
    xpReward: 20,
  },
  {
    id: 'fx-m-catalog',
    role: 'tailor',
    cadence: 'milestone',
    title: 'Create your first catalog',
    event: 'catalog-created',
    target: 1,
    coinReward: 50,
    xpReward: 20,
  },
  {
    id: 'fx-m-10',
    role: 'tailor',
    cadence: 'milestone',
    title: 'Complete 10 orders',
    event: 'order-completed',
    target: 10,
    coinReward: 200,
  },
  {
    id: 'fx-m-50',
    role: 'tailor',
    cadence: 'milestone',
    title: 'Complete 50 orders',
    event: 'order-completed',
    target: 50,
    coinReward: 500,
  },
  {
    id: 'fx-m-100',
    role: 'tailor',
    cadence: 'milestone',
    title: 'Complete 100 orders',
    event: 'order-completed',
    target: 100,
    coinReward: 1000,
  },
]

export function questDefsFor(role: GamificationRole): QuestDef[] {
  return QUEST_DEFS.filter((q) => q.role === role || q.role === 'both')
}

// ─── Economy constants ───────────────────────────────────────────────────────

export const COIN_RULES = {
  dailyOpenBase: 5,
  dailyCap: 300,
  onTimeDelivery: 50,
  earlyDeliveryBonus: 25,
  referralSignup: 50,
  referralConvert: 200,
}

/** Tier-up coin bonus indexed by the new tier's `order`. */
export const TIER_UP_COINS = [0, 250, 400, 600, 1000]

/** XP for pure value events (granted immediately, never claimed). */
export const XP_RULES: Partial<Record<GamificationEventType, number>> = {
  'order-completed': 40,
  'five-star-received': 30,
  'review-left': 10,
  'referral-converted': 60,
}

// ─── Demo seed (lived-in starting state per role) ────────────────────────────

export interface DemoSeed {
  coins: number
  xp: number
  streakCurrent: number
  streakLongest: number
  freezes: number
  stats: GamificationStats
}

export const DEMO_SEED: Record<GamificationRole, DemoSeed> = {
  client: {
    coins: 140,
    xp: 360,
    streakCurrent: 3,
    streakLongest: 7,
    freezes: 1,
    stats: {
      completedOrders: 2,
      paidOrders: 2,
      reviewsLeft: 1,
      fiveStarReviews: 0,
      referralsConverted: 0,
      reliability: 0,
      rating: 0,
    },
  },
  tailor: {
    coins: 320,
    xp: 2300,
    streakCurrent: 5,
    streakLongest: 12,
    freezes: 1,
    stats: {
      completedOrders: 18,
      paidOrders: 18,
      reviewsLeft: 0,
      fiveStarReviews: 6,
      referralsConverted: 1,
      reliability: 85,
      rating: 4.5,
    },
  },
}

// ─── Coin-store catalog ──────────────────────────────────────────────────────

export const STORE_CATALOG: StoreItem[] = [
  {
    id: 'boost:sew-post',
    category: 'boost',
    name: 'Boost a sew post',
    description: '24h higher placement in the trending styles feed.',
    price: 100,
    icon: 'rocket',
    role: 'client',
    available: true,
  },
  {
    id: 'boost:listing',
    category: 'boost',
    name: 'Boost a listing',
    description: '24h higher placement in marketplace + discover rails.',
    price: 150,
    icon: 'sparkle',
    role: 'tailor',
    available: true,
  },
  {
    id: 'frame:gold',
    category: 'cosmetic',
    name: 'Gold profile frame',
    description: 'Subtle gold ring around your avatar everywhere.',
    price: 150,
    icon: 'medal',
    available: true,
    cosmeticSlot: 'frame',
  },
  {
    id: 'frame:coral',
    category: 'cosmetic',
    name: 'Coral profile frame',
    description: 'A warm coral ring around your avatar.',
    price: 150,
    icon: 'bow',
    available: true,
    cosmeticSlot: 'frame',
  },
  {
    id: 'frame:plum',
    category: 'cosmetic',
    name: 'Plum profile frame',
    description: 'A rich plum ring around your avatar.',
    price: 200,
    icon: 'gem',
    available: true,
    cosmeticSlot: 'frame',
  },
  {
    id: 'flair:sparkle',
    category: 'cosmetic',
    name: 'Tier sparkle',
    description: 'A sparkle flair on your tier badge.',
    price: 80,
    icon: 'sparkle',
    available: true,
    cosmeticSlot: 'flair',
  },
  {
    id: 'util:freeze',
    category: 'utility',
    name: 'Streak freeze',
    description: 'Protects your streak through one missed day.',
    price: 60,
    icon: 'lock',
    available: true,
  },
  {
    id: 'util:peek',
    category: 'utility',
    name: 'Premium catalog peek',
    description: 'Preview a premium catalog for a day.',
    price: 80,
    icon: 'eye',
    available: true,
  },
  {
    id: 'util:slot',
    category: 'utility',
    name: 'Extra measurement slot',
    description: 'Save an additional measurement profile.',
    price: 100,
    icon: 'ruler-corner',
    role: 'client',
    available: true,
  },
]

export function storeItem(id: string): StoreItem | undefined {
  return STORE_CATALOG.find((item) => item.id === id)
}

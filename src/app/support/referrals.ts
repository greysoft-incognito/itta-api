import { FashionId } from '@app/models/FashionId'
import { Referral } from '@app/models/Referral'
import { User } from '@app/models/User'
import { awardGamification } from './gamification/award'
import { morphToResourceType } from 'src/core/utils'

/** Coins recorded on the referral at each stage (credited to a balance once gamification lands). */
export const REFERRAL_SIGNUP_COINS = 50
export const REFERRAL_CONVERT_COINS = 200
/** Max attributions a single referrer can accrue in a rolling week (anti-fraud). */
export const WEEKLY_REFERRAL_CAP = 20
/** A pending referral that never converts within this window lapses to `expired`. */
export const REFERRAL_EXPIRY_DAYS = 30

const WEEK_MS = 7 * 86_400_000
const DAY_MS = 86_400_000

/**
 * Attribute a new signup to a referrer's code, best-effort. Returns the created
 * referral, or null when the code is invalid or an anti-fraud rule blocks it:
 * self-referral, an already-attributed referee, or the referrer's weekly cap.
 */
export async function attributeReferral (referee: User, code: string): Promise<Referral | null> {
    const reservation = await FashionId.getByValue(code)
    if (!reservation || morphToResourceType(reservation.resourceType) !== 'user') return null

    const referrerId = reservation.resourceId
    if (referrerId === referee.id) return null // self-referral

    // A referee can only be attributed once.
    if (await Referral.query().where({ refereeId: referee.id }).first()) return null

    // Weekly cap per referrer.
    const since = new Date(Date.now() - WEEK_MS).toISOString()
    const now = new Date().toISOString()
    const recent = await Referral.query().where({ referrerId }).whereBetween('createdAt', [since, now]).count()
    if (Number(recent) >= WEEKLY_REFERRAL_CAP) return null

    const referral = await new Referral().fill({
        referrerId,
        refereeId: referee.id,
        refereeName: `${referee.firstName} ${referee.lastName}`.trim() || null,
        code: code.trim().toUpperCase(),
        status: 'pending',
        signupAt: new Date().toISOString(),
        coinsAwarded: REFERRAL_SIGNUP_COINS,
    }).save()

    await awardGamification(referrerId, { type: 'referral-signup', key: `referral-signup:${referral.id}` })

    return referral
}

/**
 * Convert a referee's pending referral on their first paid order. Idempotent:
 * once converted there is no pending referral left, so replays are no-ops.
 */
export async function convertReferral (refereeId: string): Promise<void> {
    const referral = await Referral.query().where({ refereeId, status: 'pending' }).first()
    if (!referral) return

    await referral.fill({
        status: 'converted',
        convertedAt: new Date().toISOString(),
        coinsAwarded: Number(referral.coinsAwarded ?? 0) + REFERRAL_CONVERT_COINS,
    }).save()

    await awardGamification(referral.referrerId, { type: 'referral-converted', key: `referral-converted:${referral.id}` })
}

/**
 * Lapse pending referrals that never converted within {@link REFERRAL_EXPIRY_DAYS}
 * to `expired`. Filtered and updated at the database level; returns how many
 * lapsed. Idempotent — a second run finds nothing new.
 */
export async function expirePendingReferrals (now: number = Date.now()): Promise<number> {
    const cutoff = new Date(now - REFERRAL_EXPIRY_DAYS * DAY_MS).toISOString()
    const epoch = new Date(0).toISOString()
    const stale = () => Referral.query().where({ status: 'pending' }).whereBetween('createdAt', [epoch, cutoff])

    const count = Number(await stale().count())
    if (count > 0) await stale().update({ status: 'expired' })

    return count
}

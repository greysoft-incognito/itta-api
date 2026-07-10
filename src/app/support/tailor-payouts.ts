import { createTransferRecipient, initiateTransfer } from './paystack'

import { Job } from '@app/models/Job'
import { RequestException } from '@arkstack/common'
import { TailorPayout } from '@app/models/TailorPayout'
import { TailorProfile } from '@app/models/TailorProfile'
import { notify } from './events'
import { commissionBps, payoutPolicy, payoutProcessingFee } from './settings'
import { tailorProfileFor } from './active-profile'
import { toSubunit } from './payments'

export interface TailorBalance {
    available: number
    pendingClearance: number
    lifetime: number
    currency: string
}

/**
 * A tailor's net earning on one job: the agreed price minus the tailor selling
 * commission (`commission_bps:tailor:sell`, admin-tunable). Unlike marketplace
 * orders there is no per-order buyer waiver, since the bespoke client is not a
 * marketplace buyer.
 */
function netEarning (job: Job, feeBps: number): number {
    const price = Number(job.getAttribute('price') ?? 0)

    return Math.round(price * (10_000 - feeBps) / 10_000)
}

/** A masked, human-readable summary of the tailor's payout account. */
function bankSummaryOf (profile: TailorProfile): string {
    const tail = String(profile.accountNumber ?? '').slice(-4)

    return `${profile.accountName ?? 'Account'} ••••${tail}`.trim()
}

export interface PayoutAccountSummary {
    accountName: string | null
    accountNumberMasked: string | null
    bankCode: string | null
    recipientSet: boolean
}

/**
 * The tailor's saved payout account (masked) for display, or null when none is
 * on file. `recipientSet` indicates a Paystack transfer recipient exists, i.e.
 * payouts can be requested.
 */
export async function payoutAccountSummary (userId: string, activeProfileId?: string | null): Promise<PayoutAccountSummary | null> {
    const profile = await tailorProfileFor(userId, activeProfileId)
    if (!profile) return null

    const recipientSet = Boolean(profile.paystackRecipientCode)
    if (!profile.accountNumber && !recipientSet) return null

    return {
        accountName: profile.accountName ?? null,
        accountNumberMasked: profile.accountNumber ? `••••${String(profile.accountNumber).slice(-4)}` : null,
        bankCode: profile.bankCode ?? null,
        recipientSet,
    }
}

/**
 * Available-to-withdraw, pending-clearance, and lifetime earnings for a tailor.
 * Completed jobs clear into `lifetime`; active (in-flight) jobs sit in
 * `pendingClearance`. `available` is lifetime minus already pending/paid payouts.
 * Disputed and cancelled jobs are excluded from both buckets.
 */
export async function computeTailorBalance (userId: string, activeProfileId?: string | null): Promise<TailorBalance> {
    const profile = await tailorProfileFor(userId, activeProfileId)
    if (!profile) return { available: 0, pendingClearance: 0, lifetime: 0, currency: 'NGN' }

    const feeBps = await commissionBps('tailor', 'sell')
    const jobs = (await Job.query()
        .where({ providerType: 'TailorProfile', providerId: profile.id })
        .whereIn('status', ['active', 'completed'])
        .get()).all()

    let lifetime = 0
    let pendingClearance = 0
    for (const job of jobs) {
        const net = netEarning(job, feeBps)
        if (String(job.getAttribute('status')) === 'completed') lifetime += net
        else pendingClearance += net
    }

    // Reservation is scoped to this profile, not the user: a curator's studios
    // each withdraw against their own earnings (see tailorProfileId on payouts).
    const payouts = (await TailorPayout.query()
        .where({ tailorProfileId: profile.id })
        .whereIn('status', ['pending', 'paid'])
        .get()).all()
    const reserved = payouts.reduce((sum, p) => sum + Number(p.getAttribute('amount') ?? 0), 0)

    return { available: Math.max(0, lifetime - reserved), pendingClearance, lifetime, currency: 'NGN' }
}

/**
 * Create (or update) the tailor's Paystack transfer recipient from bank details
 * and persist it on their profile. Required before requesting a payout.
 */
export async function setPayoutAccount (userId: string, input: {
    bankCode: string
    accountNumber: string
    accountName: string
}, activeProfileId?: string | null): Promise<TailorProfile> {
    const profile = await tailorProfileFor(userId, activeProfileId)
    if (!profile) throw new RequestException('A tailor profile is required', 422)

    const recipient = await createTransferRecipient({
        name: input.accountName,
        accountNumber: input.accountNumber,
        bankCode: input.bankCode,
    })

    await profile.fill({
        bankCode: input.bankCode,
        accountNumber: input.accountNumber,
        accountName: input.accountName,
        paystackRecipientCode: recipient.recipientCode,
    }).save()

    return profile
}

/**
 * Request a payout of `amount` (whole naira) against the tailor's available
 * balance, sending it to Paystack as a Transfer. The payout is recorded `pending`
 * and finalised by the transfer webhook; a synchronous provider error marks it
 * `failed` (which frees the reserved balance) and returns the failed record. The
 * `tpayout_` reference prefix distinguishes it from seller payouts on the shared
 * transfer webhook.
 */
export async function requestPayout (userId: string, amount: number, activeProfileId?: string | null): Promise<TailorPayout> {
    if (!(amount > 0)) throw new RequestException('Payout amount must be greater than zero', 422)

    const policy = await payoutPolicy()
    if (amount < policy.minAmount) {
        throw new RequestException(`The minimum withdrawal is ₦${policy.minAmount.toLocaleString()}`, 422)
    }

    const balance = await computeTailorBalance(userId, activeProfileId)
    if (amount > balance.available) {
        throw new RequestException('Payout amount exceeds your available balance', 422)
    }

    const profile = await tailorProfileFor(userId, activeProfileId)
    if (!profile?.paystackRecipientCode) {
        throw new RequestException('Add a payout account before requesting a payout', 422)
    }

    // The fee is withheld from the requested amount; the tailor receives the net.
    const processingFee = payoutProcessingFee(amount, policy)
    const net = amount - processingFee

    // The payout belongs to the profile's owner (so a curator-triggered payout on a
    // managed profile settles to the owner, never the curator). For owned profiles
    // profile.userId === userId, so this is unchanged.
    const payout = await new TailorPayout().fill({
        tailorId: profile.userId,
        tailorProfileId: profile.id,
        amount,
        processingFee,
        currency: 'NGN',
        status: 'pending',
        bankSummary: bankSummaryOf(profile),
        providerRecipientCode: profile.paystackRecipientCode,
    }).save()

    try {
        const transfer = await initiateTransfer({
            recipientCode: profile.paystackRecipientCode,
            amountSubunit: toSubunit(net),
            reason: `Itta tailor payout ${payout.id}`,
            reference: `tpayout_${payout.id}`,
        })

        const patch: Record<string, unknown> = {
            providerTransferCode: transfer.transferCode,
            providerReference: transfer.reference ?? `tpayout_${payout.id}`,
            providerData: transfer.raw,
        }
        // Some accounts settle synchronously; otherwise the webhook finalises it.
        if (transfer.status === 'success') {
            patch.status = 'paid'
            patch.paidAt = new Date().toISOString()
        }
        await payout.fill(patch).save()
    } catch (error) {
        await payout.fill({ status: 'failed', failureReason: (error as Error).message }).save()
    }

    return payout
}

/**
 * Finalise a payout from a Paystack `transfer.success` / `transfer.failed` /
 * `transfer.reversed` webhook, idempotently. Matches by our reference or the
 * provider transfer code. A paid payout stays paid. Returns null when no tailor
 * payout matches (so the caller can fall through to the seller path).
 */
export async function applyTransferEvent (event: string, data: Record<string, unknown>): Promise<TailorPayout | null> {
    const reference = data.reference != null ? String(data.reference) : null
    const transferCode = data.transfer_code != null ? String(data.transfer_code) : null

    let payout = reference ? await TailorPayout.query().where({ providerReference: reference }).first() : null
    if (!payout && transferCode) payout = await TailorPayout.query().where({ providerTransferCode: transferCode }).first()
    if (!payout) return null
    if (payout.status === 'paid') return payout

    if (event === 'transfer.success') {
        await payout.fill({ status: 'paid', paidAt: new Date().toISOString(), providerData: data }).save()
        await notify({
            userId: payout.tailorId,
            recipientRole: 'tailor',
            type: 'payout-paid',
            title: 'Payout sent',
            description: `Your payout of ₦${Number(payout.amount ?? 0).toLocaleString()} has been sent.`,
            dedupeKey: `payout-paid:${payout.id}`,
        })
    } else if (event === 'transfer.failed' || event === 'transfer.reversed') {
        await payout.fill({
            status: 'failed',
            failureReason: data.reason != null ? String(data.reason) : 'Transfer failed',
            providerData: data,
        }).save()
        await notify({
            userId: payout.tailorId,
            recipientRole: 'tailor',
            type: 'payout-failed',
            title: 'Payout failed',
            description: 'Your payout could not be completed. The amount is back in your balance.',
            dedupeKey: `payout-failed:${payout.id}`,
        })
    }

    return payout
}
